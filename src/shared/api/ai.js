// ── AI 辅助接口 ──
import { request, requestStream } from './request.js'
import { consumeEventStream } from '@/shared/utils/eventStream.js'

export function fetchAiStatus() {
  return request('/ai/status')
}

export function aiAssist(payload) {
  // 大模型生成可能超过默认 10 秒，单独放宽超时
  return request('/ai/assist', { method: 'POST', body: payload, timeout: 35000 })
}

export function aiChat(payload) {
  return request('/ai/chat', { method: 'POST', body: payload, timeout: 35000 })
}

/**
 * AI 助教流式对话。
 * @param {Object} payload 请求体
 * @param {{ signal?: AbortSignal, onDelta?: (text: string) => void, onDone?: (meta: Object) => void }} handlers
 */
export async function aiChatStream(payload, { signal, onDelta, onDone } = {}) {
  const { response, cleanup } = await requestStream('/ai/chat/stream', {
    body: payload,
    signal,
  })

  let streamError = null
  try {
    await consumeEventStream(response, (event, rawData) => {
      let data = {}
      try {
        data = rawData ? JSON.parse(rawData) : {}
      } catch {
        return
      }

      if (event === 'delta' && typeof data.content === 'string') {
        onDelta?.(data.content)
      } else if (event === 'done') {
        onDone?.(data)
      } else if (event === 'error') {
        streamError = new Error(data.message || 'AI 调用失败，请稍后重试')
        streamError.status = data.status || 502
      }
    })
  } catch (error) {
    if (signal?.aborted) {
      const stopped = new Error('已停止生成')
      stopped.name = 'AbortError'
      throw stopped
    }
    throw error
  } finally {
    cleanup()
  }

  if (streamError) throw streamError
}
