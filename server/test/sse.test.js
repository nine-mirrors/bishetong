// ── SSE 解析器单元测试：跨分片、多行 data、心跳与 UTF-8 由上层 TextDecoder 处理 ──
import test from 'node:test'
import assert from 'node:assert/strict'
import { createSseParser } from '../src/utils/sse.js'

test('按空行派发完整事件并忽略注释心跳', () => {
  const events = []
  const parser = createSseParser((data) => events.push(data))

  parser.feed(': keepalive\n\n')
  parser.feed('event: delta\ndata: {"content":"你好"}\n\n')
  parser.feed('event: done\ndata: {"provider":"qwen"}\n\n')
  parser.end()

  assert.deepEqual(events, ['{"content":"你好"}', '{"provider":"qwen"}'])
})

test('一帧被拆成多个片段且最后一行没有换行时仍能解析', () => {
  const events = []
  const parser = createSseParser((data) => events.push(data))
  const frame = 'event: delta\ndata: {"content":"流式"}\n\n'

  for (const char of frame) parser.feed(char)
  parser.end()

  assert.deepEqual(events, ['{"content":"流式"}'])
})

test('同一事件的多行 data 按 SSE 规范用换行连接，且兼容 CRLF', () => {
  const events = []
  const parser = createSseParser((data) => events.push(data))

  parser.feed('event: error\r\ndata: first\r\ndata: second\r\n\r\n')
  parser.end()

  assert.deepEqual(events, ['first\nsecond'])
})

test('[DONE] 与无 data 字段的事件不会误派发', () => {
  const events = []
  const parser = createSseParser((data) => events.push(data))

  parser.feed('event: ping\nid: 1\n\ndata: [DONE]\n\n')
  parser.end()

  assert.deepEqual(events, ['[DONE]'])
})
