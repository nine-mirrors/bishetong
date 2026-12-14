// ── AI 辅助：千问 / DeepSeek（OpenAI 兼容接口，可选） ──
import { env } from '../config/env.js'
import { HttpError } from '../utils/httpError.js'
import { createSseParser } from '../utils/sse.js'

const PROVIDERS = {
  qwen: {
    label: '通义千问',
    baseUrl: env.ai.qwen.baseUrl,
    apiKey: env.ai.qwen.apiKey,
    model: env.ai.qwen.model,
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: env.ai.deepseek.baseUrl,
    apiKey: env.ai.deepseek.apiKey,
    model: env.ai.deepseek.model,
  },
}

function resolveDefaultKey() {
  if (env.ai.provider && PROVIDERS[env.ai.provider]?.apiKey) return env.ai.provider
  const found = Object.keys(PROVIDERS).find((key) => PROVIDERS[key].apiKey)
  return found || ''
}

export function aiStatus() {
  const providers = Object.entries(PROVIDERS).map(([key, item]) => ({
    key,
    label: item.label,
    model: item.model,
    enabled: Boolean(item.apiKey),
  }))
  return {
    enabled: providers.some((item) => item.enabled),
    defaultProvider: resolveDefaultKey() || null,
    providers,
  }
}

async function requestCompletion(key, config, { messages, temperature, maxTokens }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30000)
  let response
  try {
    response = await fetch(`${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    })
  } catch (error) {
    throw new HttpError(
      502,
      error.name === 'AbortError' ? `${config.label}响应超时` : `${config.label}连接失败`,
    )
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    console.warn('[ai] 调用失败：', key, response.status, detail.slice(0, 200))
    throw new HttpError(502, `${config.label}调用失败（${response.status}）`)
  }

  const data = await response.json().catch(() => null)
  const content = data?.choices?.[0]?.message?.content?.trim()
  if (!content) throw new HttpError(502, `${config.label}未返回有效内容`)

  return { content, provider: key, model: config.model }
}

const STREAM_IDLE_TIMEOUT = 60_000

/**
 * 流式请求单个模型。
 * @param {(delta: string) => void} onDelta 每收到一段正文立即回调
 * @param {AbortSignal} [signal] 客户端断开或主动停止时中止上游请求
 */
async function requestStream(key, config, { messages, temperature, maxTokens, onDelta, signal }) {
  const controller = new AbortController()
  let timedOut = false
  let idleTimer = null
  let upstream = null

  const abort = () => controller.abort()
  if (signal) {
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
  }

  const resetIdleTimer = () => {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, STREAM_IDLE_TIMEOUT)
  }

  try {
    resetIdleTimer()
    try {
      upstream = await fetch(`${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: true,
          stream_options: { include_usage: false },
        }),
        signal: controller.signal,
      })
    } catch (error) {
      if (signal?.aborted) throw new HttpError(499, '客户端已停止生成')
      throw new HttpError(502, timedOut ? `${config.label}响应超时` : `${config.label}连接失败`)
    }

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '')
      console.warn('[ai] 流式调用失败：', key, upstream.status, detail.slice(0, 200))
      throw new HttpError(502, `${config.label}调用失败（${upstream.status}）`)
    }
    if (!upstream.body) throw new HttpError(502, `${config.label}未返回有效数据流`)

    const reader = upstream.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let content = ''
    let providerError = ''

    const parser = createSseParser((data) => {
      if (data === '[DONE]') return
      let payload
      try {
        payload = JSON.parse(data)
      } catch {
        // 忽略心跳或不完整事件，完整业务错误会在下方显式处理
        return
      }
      if (payload.error?.message) {
        providerError = String(payload.error.message).slice(0, 200)
        return
      }
      const delta = payload.choices?.[0]?.delta?.content
      if (typeof delta === 'string' && delta) {
        content += delta
        onDelta(delta)
      }
    })

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        resetIdleTimer()
        parser.feed(decoder.decode(value, { stream: true }))
      }
      parser.feed(decoder.decode())
      parser.end()
    } catch (error) {
      if (signal?.aborted) throw new HttpError(499, '客户端已停止生成')
      if (timedOut) throw new HttpError(504, `${config.label}生成超时，请重试`)
      throw new HttpError(502, `${config.label}数据流中断`)
    }

    if (signal?.aborted) throw new HttpError(499, '客户端已停止生成')
    if (providerError) throw new HttpError(502, `${config.label}生成失败：${providerError}`)
    if (!content.trim()) throw new HttpError(502, `${config.label}未返回有效内容`)

    return { provider: key, model: config.model, content }
  } finally {
    clearTimeout(idleTimer)
    signal?.removeEventListener('abort', abort)
  }
}

/**
 * 流式对话：仅在尚未输出任何正文时切换备用模型。
 * @returns {Promise<{provider: string, model: string, content: string}>}
 */
export async function chatStream({
  messages,
  provider,
  temperature = 0.5,
  maxTokens = 700,
  onDelta,
  signal,
}) {
  const configured = Object.keys(PROVIDERS).filter((key) => PROVIDERS[key].apiKey)
  const preferred = provider || resolveDefaultKey()
  const order =
    preferred && PROVIDERS[preferred]?.apiKey
      ? [preferred, ...configured.filter((key) => key !== preferred)]
      : configured

  if (order.length === 0) {
    throw new HttpError(
      503,
      'AI 服务未配置，请在 server/.env 填写 QWEN_API_KEY 或 DEEPSEEK_API_KEY',
    )
  }

  let emitted = false
  let lastError = null
  for (const [index, key] of order.entries()) {
    try {
      return await requestStream(key, PROVIDERS[key], {
        messages,
        temperature,
        maxTokens,
        signal,
        onDelta: (delta) => {
          emitted = true
          onDelta?.(delta)
        },
      })
    } catch (error) {
      lastError = error
      // 已向客户端输出部分内容后不能换模型重写，否则回答会拼接错乱
      if (emitted || signal?.aborted || index === order.length - 1) throw error
      console.warn(`[ai] ${PROVIDERS[key].label}流式连接失败，尝试备用模型`)
    }
  }

  throw lastError
}

export async function chat({ messages, provider, temperature = 0.5, maxTokens = 700 }) {
  const configured = Object.keys(PROVIDERS).filter((key) => PROVIDERS[key].apiKey)
  const preferred = provider || resolveDefaultKey()
  const order =
    preferred && PROVIDERS[preferred]?.apiKey
      ? [preferred, ...configured.filter((key) => key !== preferred)]
      : configured

  if (order.length === 0) {
    throw new HttpError(
      503,
      'AI 服务未配置，请在 server/.env 填写 QWEN_API_KEY 或 DEEPSEEK_API_KEY',
    )
  }

  let lastError = null
  for (const [index, key] of order.entries()) {
    try {
      return await requestCompletion(key, PROVIDERS[key], { messages, temperature, maxTokens })
    } catch (error) {
      lastError = error
      if (index < order.length - 1) {
        console.warn(`[ai] ${PROVIDERS[key].label}不可用，尝试备用模型`)
      }
    }
  }

  throw lastError
}
