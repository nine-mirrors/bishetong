import { describe, expect, it } from 'vitest'
import { consumeEventStream } from './eventStream.js'

function streamFromChunks(chunks) {
  const encoder = new TextEncoder()
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
        controller.close()
      },
    }),
  )
}

describe('consumeEventStream', () => {
  it('解析 delta / done 事件并忽略心跳', async () => {
    const events = []
    const response = streamFromChunks([
      ': keepalive\n\n',
      'event: delta\ndata: {"content":"你"}\n\n',
      'event: delta\ndata: {"content":"好"}\n\n',
      'event: done\ndata: {"provider":"qwen"}\n\n',
    ])

    await consumeEventStream(response, (event, data) => events.push([event, JSON.parse(data)]))

    expect(events).toEqual([
      ['delta', { content: '你' }],
      ['delta', { content: '好' }],
      ['done', { provider: 'qwen' }],
    ])
  })

  it('逐字符分片和被拆开的中文 UTF-8 字节都不会产生乱码', async () => {
    const raw = 'event: delta\ndata: {"content":"毕业设计"}\n\n'
    const encoder = new TextEncoder()
    const bytes = encoder.encode(raw)
    const response = new Response(
      new ReadableStream({
        start(controller) {
          // 每个字节单独入队，强制切断多字节字符和 SSE 行
          for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
          controller.close()
        },
      }),
    )
    const chunks = []

    await consumeEventStream(response, (event, data) => {
      if (event === 'delta') chunks.push(JSON.parse(data).content)
    })

    expect(chunks.join('')).toBe('毕业设计')
  })

  it('最后一帧缺少结束空行时仍会被处理', async () => {
    const response = streamFromChunks(['event: done\ndata: {"provider":"deepseek"}'])
    let provider = ''

    await consumeEventStream(response, (event, data) => {
      if (event === 'done') provider = JSON.parse(data).provider
    })

    expect(provider).toBe('deepseek')
  })
})
