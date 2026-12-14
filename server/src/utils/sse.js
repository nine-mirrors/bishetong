// ── Server-Sent Events 帧解析与写出 ──
// 上游可能把一帧拆成多个 TCP 分片，必须保留行缓冲与未派发的 data 行。

/**
 * 创建 SSE 解析器。
 * @param {(data: string) => void} onData 收到完整事件时回调，data 已按规范用换行拼接
 */
export function createSseParser(onData) {
  let buffer = ''
  let dataLines = []

  function dispatch() {
    if (dataLines.length === 0) return
    const data = dataLines.join('\n')
    dataLines = []
    onData(data)
  }

  function handleLine(line) {
    // 空行表示一个事件结束；以冒号开头的是注释/心跳
    if (line === '') {
      dispatch()
      return
    }
    if (line.startsWith(':')) return

    const colonIndex = line.indexOf(':')
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex)
    if (field !== 'data') return

    let value = colonIndex === -1 ? '' : line.slice(colonIndex + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    dataLines.push(value)
  }

  function feed(chunk) {
    buffer += chunk
    const lines = buffer.split(/\r?\n/)
    // 最后一段可能是尚未收到换行符的半行，留到下一次处理
    buffer = lines.pop() ?? ''
    for (const line of lines) handleLine(line)
  }

  function end() {
    if (buffer) {
      handleLine(buffer)
      buffer = ''
    }
    dispatch()
  }

  return { feed, end }
}

/** 向 Express 响应写入一帧 SSE */
export function writeSse(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}
