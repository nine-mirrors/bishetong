// ── 课题接口 ──
import { request } from './request.js'

export function fetchTopics(params) {
  return request('/topics', { params })
}

export function createTopic(payload) {
  return request('/topics', { method: 'POST', body: payload })
}

// 教务发布课题时需要指定归属导师
export function fetchTopicAdvisors() {
  return request('/topics/advisors')
}

export function applyTopic(id, statement) {
  return request(`/topics/${id}/apply`, { method: 'POST', body: { statement } })
}
