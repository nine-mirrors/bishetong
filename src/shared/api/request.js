// ── API 请求封装 ──
// 职责：统一 baseURL、JSON 序列化、JWT 注入、超时与错误提示
// 规范依据：CLAUDE.md §5.1 #8 — 请求状态统一处理

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'
const TOKEN_KEY = 'bishe_token'
const TIMEOUT = 10000

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || ''
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

// 401 统一处理：由应用入口注册，负责重置登录态并跳转登录页。
// request.js 不直接依赖 store / router，避免循环引用。
let unauthorizedHandler = null

export function onUnauthorized(handler) {
  unauthorizedHandler = handler
}

function handleUnauthorized() {
  clearToken()
  if (unauthorizedHandler) unauthorizedHandler()
}

/**
 * 发起请求
 * @param {string} url — 以 / 开头的接口路径
 * @param {Object} options
 * @param {string} [options.method]
 * @param {Object} [options.body]
 * @param {Object} [options.params] — query 参数，空值自动忽略
 * @param {boolean} [options.auth] — 是否携带 token，默认 true
 * @returns {Promise<any>}
 */
export async function request(url, options = {}) {
  const { method = 'GET', body, params, auth = true, timeout = TIMEOUT } = options

  const query = new URLSearchParams()
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value))
    }
  })
  const queryString = query.toString()
  const target = `${BASE_URL}${url}${queryString ? `?${queryString}` : ''}`

  const headers = { Accept: 'application/json' }
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json'

  const token = getToken()
  if (auth && token) headers.Authorization = `Bearer ${token}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)

  let response
  try {
    response = await fetch(target, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (error) {
    const message =
      error.name === 'AbortError' ? '请求超时，请稍后重试' : '网络异常，请确认后端服务已启动'
    throw new HttpError(0, message)
  } finally {
    clearTimeout(timer)
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401) handleUnauthorized()
    throw new HttpError(response.status, data?.message || `请求失败（${response.status}）`)
  }
  return data
}

/**
 * 发起流式请求。
 * 与普通 request 不同：响应头到达后不能用固定总超时中断，正文读取由调用方和
 * AbortSignal 控制；首字节/响应头仍保留 20 秒连接超时。
 * @param {string} url
 * @param {{ method?: string, body?: Object, auth?: boolean, signal?: AbortSignal }} options
 * @returns {Promise<{ response: Response, cleanup: () => void }>} cleanup 必须在读取结束后调用
 */
export async function requestStream(url, options = {}) {
  const { method = 'POST', body, auth = true, signal } = options
  const headers = { Accept: 'text/event-stream' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const token = getToken()
  if (auth && token) headers.Authorization = `Bearer ${token}`

  const controller = new AbortController()
  let timedOut = false
  const abortFromCaller = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', abortFromCaller, { once: true })
  }

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, 20000)

  let response
  try {
    response = await fetch(`${BASE_URL}${url}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
  } catch {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abortFromCaller)
    if (signal?.aborted) throw new HttpError(0, '已停止生成')
    throw new HttpError(0, timedOut ? 'AI 响应超时，请稍后重试' : '网络异常，请确认后端服务已启动')
  }
  // 注意：这里只清除响应头超时，不能移除外部 signal 监听；
  // 流式正文读取期间用户点击“停止”仍需通过该监听器中断 fetch。
  clearTimeout(timer)

  if (!response.ok) {
    if (response.status === 401) handleUnauthorized()
    signal?.removeEventListener('abort', abortFromCaller)
    const data = await response.json().catch(() => null)
    throw new HttpError(response.status, data?.message || `请求失败（${response.status}）`)
  }

  return {
    response,
    cleanup: () => signal?.removeEventListener('abort', abortFromCaller),
  }
}

/**
 * 上传文件（支持真实进度回调）
 * fetch 无法获取上传进度，这里单独使用 XHR，错误处理与 request 保持一致。
 * @param {string} url
 * @param {FormData} formData
 * @param {{ timeout?: number, onProgress?: (percent: number) => void }} [options]
 */
export function uploadFile(url, formData, { timeout = 60000, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE_URL}${url}`)
    xhr.timeout = timeout

    const token = getToken()
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('Accept', 'application/json')

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !onProgress) return
      onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
    }

    xhr.onload = () => {
      let data = null
      try {
        data = JSON.parse(xhr.responseText)
      } catch {
        data = null
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data)
        return
      }
      if (xhr.status === 401) handleUnauthorized()
      reject(new HttpError(xhr.status, data?.message || `上传失败（${xhr.status}）`))
    }

    xhr.onerror = () => reject(new HttpError(0, '网络异常，请确认后端服务已启动'))
    xhr.ontimeout = () => reject(new HttpError(0, '上传超时，请稍后重试'))

    xhr.send(formData)
  })
}

/**
 * 以附件形式下载受保护的文件（携带 JWT，经 Blob 落地）
 * @param {string} url — 以 / 开头的接口路径
 * @param {string} filename
 * @param {string} [errorMessage]
 */
export async function downloadFile(url, filename, errorMessage = '下载失败') {
  const token = getToken()
  let response
  try {
    response = await fetch(`${BASE_URL}${url}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
  } catch {
    throw new HttpError(0, '网络异常，请确认后端服务已启动')
  }

  if (!response.ok) {
    if (response.status === 401) handleUnauthorized()
    const data = await response.json().catch(() => null)
    throw new HttpError(response.status, data?.message || errorMessage)
  }

  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename || 'download'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)
}

export default request
