// ── 写路径接口测试：立项归属 / 阶段归档约束 / 成绩 / 盲审 ──
// 与 http.test.js 相同，使用内存 Prisma 替身，不依赖真实数据库。
import test, { before, after, mock } from 'node:test'
import assert from 'node:assert/strict'

process.env.DATABASE_URL ||= 'mysql://test:test@localhost:3306/test'
process.env.JWT_SECRET ||= 'test-only-secret'

const USERS = new Map([
  ['u-admin', { id: 'u-admin', role: 'ADMIN', isActive: true, tokenVersion: 0 }],
  ['u-advisor', { id: 'u-advisor', role: 'ADVISOR', isActive: true, tokenVersion: 0 }],
  ['u-student', { id: 'u-student', role: 'STUDENT', isActive: true, tokenVersion: 0 }],
])

const state = {
  lastTopic: null,
  lastGrade: null,
  lastPublish: null,
  project: null,
  grade: null,
  blindReview: null,
}

const prisma = {
  user: {
    findUnique: async ({ where }) => {
      if (where.id) return USERS.get(where.id) || null
      return null
    },
  },
  topic: {
    create: async ({ data }) => {
      state.lastTopic = data
      return { id: 'topic-new', ...data }
    },
  },
  project: {
    findUnique: async ({ where }) => (state.project?.id === where.id ? state.project : null),
    update: async ({ where, data }) => {
      state.project = { ...state.project, ...data, id: where.id }
      return state.project
    },
  },
  archive: {
    findUnique: async () => null,
    create: async ({ data }) => data,
  },
  grade: {
    findUnique: async ({ where }) =>
      state.grade && state.grade.projectId === where.projectId ? state.grade : null,
    upsert: async ({ where, create, update }) => {
      state.lastGrade = { projectId: where.projectId, ...(state.grade ? update : create) }
      state.grade = { id: 'grade-1', ...state.lastGrade }
      return state.grade
    },
    update: async ({ where, data }) => {
      state.lastPublish = data
      state.grade = { ...state.grade, ...data, projectId: where.projectId }
      return state.grade
    },
  },
  blindReview: {
    findUnique: async ({ where }) =>
      state.blindReview?.id === where.id ? state.blindReview : null,
    update: async ({ where, data }) => {
      state.blindReview = { ...state.blindReview, ...data, id: where.id }
      return state.blindReview
    },
  },
  notification: { create: async ({ data }) => ({ id: 'n-1', ...data }) },
  activityLog: { create: async ({ data }) => ({ id: 'log-1', ...data }) },
}

mock.module('../src/lib/prisma.js', { namedExports: { prisma } })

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

async function call(path, { userId = 'u-admin', method = 'GET', body } = {}) {
  const headers = { Authorization: `Bearer ${signToken({ sub: userId })}` }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let parsed = text
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = text
  }
  return { response, body: parsed }
}

function resetProject(overrides = {}) {
  state.project = {
    id: 'p1',
    title: '测试项目',
    studentId: 'u-student',
    advisorId: 'u-advisor',
    currentPhase: 'TOPIC',
    ...overrides,
  }
}

test('教务发布课题未指定导师时返回 400', async () => {
  const { response, body } = await call('/api/topics', {
    method: 'POST',
    body: { title: '课题', description: '简介', capacity: 1 },
  })
  assert.equal(response.status, 400)
  assert.match(body.message, /归属导师/)
})

test('教务发布课题时按指定的导师写入 advisorId', async () => {
  const { response } = await call('/api/topics', {
    method: 'POST',
    body: { title: '课题', description: '简介', capacity: 2, advisorId: 'u-advisor' },
  })
  assert.equal(response.status, 201)
  assert.equal(state.lastTopic.advisorId, 'u-advisor')
})

test('导师发布课题时忽略请求体中的 advisorId，固定归属本人', async () => {
  const { response } = await call('/api/topics', {
    userId: 'u-advisor',
    method: 'POST',
    body: { title: '课题', description: '简介', capacity: 1, advisorId: 'u-admin' },
  })
  assert.equal(response.status, 201)
  assert.equal(state.lastTopic.advisorId, 'u-advisor')
})

test('阶段推进不能直接把项目置为 ARCHIVED', async () => {
  resetProject({ currentPhase: 'DEFENSE' })
  const { response, body } = await call('/api/projects/p1/phase', {
    method: 'PATCH',
    body: { phase: 'ARCHIVED' },
  })
  assert.equal(response.status, 409)
  assert.match(body.message, /归档接口/)
})

test('阶段推进仍可按顺序逐级推进', async () => {
  resetProject({ currentPhase: 'TOPIC' })
  const { response, body } = await call('/api/projects/p1/phase', {
    method: 'PATCH',
    body: { phase: 'PROPOSAL' },
  })
  assert.equal(response.status, 200)
  assert.equal(body.currentPhase, 'PROPOSAL')
})

test('归档接口拒绝跨阶段直写，要求先完成答辩阶段', async () => {
  resetProject({ currentPhase: 'MIDTERM' })
  const { response, body } = await call('/api/projects/p1/archive', {
    method: 'POST',
  })
  assert.equal(response.status, 409)
  assert.match(body.message, /DEFENSE/)
})

test('成绩录入按共享权重计算总评与等级', async () => {
  resetProject()
  state.grade = null
  const { response, body } = await call('/api/projects/p1/grade', {
    userId: 'u-advisor',
    method: 'PUT',
    body: { advisorScore: 88, reviewerScore: 85, defenseScore: 90 },
  })
  assert.equal(response.status, 200)
  assert.equal(body.finalScore, 87.9)
  assert.equal(body.level, '良好')
})

test('成绩发布校验三项齐全并写入发布时间', async () => {
  resetProject()
  state.grade = {
    id: 'grade-1',
    projectId: 'p1',
    finalScore: 87.9,
    level: '良好',
    status: 'DRAFT',
  }
  const { response, body } = await call('/api/projects/p1/grade/publish', { method: 'POST' })
  assert.equal(response.status, 200)
  assert.equal(body.status, 'PUBLISHED')
  assert.ok(state.lastPublish.publishedAt instanceof Date)
})

test('盲审提交写入评分、意见与提交状态', async () => {
  state.blindReview = {
    id: 'br1',
    projectId: 'p1',
    reviewerId: 'u-advisor',
    status: 'ASSIGNED',
  }
  const { response, body } = await call('/api/blind-reviews/br1/submit', {
    userId: 'u-advisor',
    method: 'POST',
    body: { score: 91.25, comment: '工作量充分，结构完整' },
  })
  assert.equal(response.status, 200)
  assert.equal(body.score, 91.3)
  assert.equal(body.status, 'SUBMITTED')
})
