// ── AI SSE 路由测试：鉴权、参数校验、事件顺序与错误帧 ──
import test, { before, after, mock } from 'node:test'
import assert from 'node:assert/strict'

process.env.DATABASE_URL ||= 'mysql://test:test@localhost:3306/test'
process.env.JWT_SECRET ||= 'test-only-secret'

mock.module('../src/lib/prisma.js', {
  namedExports: {
    prisma: {
      user: {
        findUnique: async () => ({
          id: 'u-student',
          role: 'STUDENT',
          isActive: true,
          tokenVersion: 0,
        }),
      },
    },
  },
})

const streamCalls = []
let streamMode = 'success'

mock.module('../src/services/ai.service.js', {
  namedExports: {
    aiStatus: () => ({ enabled: streamMode !== 'unconfigured' }),
    chat: async () => ({ content: 'ok' }),
    chatStream: async (options) => {
      streamCalls.push(options)
      if (streamMode === 'failure') throw Object.assign(new Error('上游不可用'), { status: 502 })
      options.onDelta?.('你好')
      options.onDelta?.('，流式回答')
      return { provider: 'qwen', model: 'qwen-plus', content: '你好，流式回答' }
    },
  },
})

const { default: app } = await import('../src/app.js')
const { signToken } = await import('../src/utils/jwt.js')

let server
let baseUrl

before(async () => {
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  server.closeAllConnections?.()
  await new Promise((resolve) => server.close(resolve))
})

function streamRequest(body, token = signToken({ sub: 'u-student', role: 'STUDENT' })) {
  return fetch(`${baseUrl}/api/ai/chat/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(body),
  })
}

test('未登录访问流式接口返回 401', async () => {
  const response = await streamRequest({ messages: [{ role: 'user', content: '你好' }] }, '')
  assert.equal(response.status, 401)
})

test('消息为空或格式错误时在建立 SSE 前返回 400', async () => {
  const empty = await streamRequest({ messages: [] })
  const invalid = await streamRequest({ messages: 'not-array' })

  assert.equal(empty.status, 400)
  assert.equal(invalid.status, 400)
})

test('成功时依次返回 ready、两个 delta 和 done 帧', async () => {
  streamMode = 'success'
  const response = await streamRequest({
    context: '优秀论文',
    messages: [{ role: 'user', content: '评选条件' }],
  })
  const text = await response.text()

  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/event-stream/)
  assert.equal(response.headers.get('x-accel-buffering'), 'no')

  const events = [...text.matchAll(/event: (\w+)\ndata: (.*)/g)].map((match) => [
    match[1],
    JSON.parse(match[2]),
  ])
  assert.deepEqual(
    events.map(([event]) => event),
    ['ready', 'delta', 'delta', 'done'],
  )
  assert.equal(events[1][1].content, '你好')
  assert.equal(events[2][1].content, '，流式回答')
  assert.equal(events[3][1].provider, 'qwen')
  assert.match(streamCalls.at(-1).messages[0].content, /当前页面：优秀论文/)
})

test('上游失败时通过 SSE error 帧返回，不让连接悬挂', async () => {
  streamMode = 'failure'
  const response = await streamRequest({ messages: [{ role: 'user', content: '你好' }] })
  const text = await response.text()

  assert.equal(response.status, 200)
  assert.match(text, /event: error/)
  assert.match(text, /上游不可用/)
  assert.match(text, /"status":502/)
})

test('未配置模型 Key 时返回 503 JSON，由前端使用本地规则', async () => {
  streamMode = 'unconfigured'
  const response = await streamRequest({ messages: [{ role: 'user', content: '盲审' }] })
  const data = await response.json()

  assert.equal(response.status, 503)
  assert.match(data.message, /AI 服务未配置/)
})
