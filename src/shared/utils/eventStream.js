// ── 浏览器端 SSE 帧解析（支持 event / data 字段与跨 chunk 半行） ──

/**
 * 逐块读取 Response.body 并派发 SSE 事件。
 * @param {Response} response 已通过 HTTP 状态检查的 fetch 响应
 * @param {(event: string, data: string) => void} onEvent
 */
export async function consumeEventStream(response, onEvent) {
  if (!response.body) throw new Error('当前浏览器不支持流式响应')

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  function dispatch(block) {
    if (!block.trim()) return
    let event = 'message'
    const dataLines = []

    for (const rawLine of block.split(/\r?\n/)) {
      if (!rawLine || rawLine.startsWith(':')) continue
      const separator = rawLine.indexOf(':')
      const field = separator === -1 ? rawLine : rawLine.slice(0, separator)
      let value = separator === -1 ? '' : rawLine.slice(separator + 1)
      if (value.startsWith(' ')) value = value.slice(1)

      if (field === 'event') event = value
      if (field === 'data') dataLines.push(value)
    }

    if (dataLines.length) onEvent(event, dataLines.join('\n'))
  }

  function consumeBuffer(final = false) {
    // 兼容 \n\n、\r\r 与 \r\n\r\n 三种事件分隔形式
    const frames = buffer.split(/\r?\n\r?\n|\r\r/)
    const remainder = frames.pop() || ''
    buffer = final ? '' : remainder
    for (const frame of frames) dispatch(frame)
    // 连接结束时最后一帧可能没有额外空行，也要处理
    if (final && remainder) dispatch(remainder)
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    consumeBuffer()
  }

  buffer += decoder.decode()
  consumeBuffer(true)
}
