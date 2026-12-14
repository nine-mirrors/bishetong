// ── 角色数据范围：后端各列表/统计/导出接口共用 ──
// 学生只看自己的数据，导师只看自己指导的数据，教务看全量。
export function projectScope(user) {
  if (user.role === 'STUDENT') return { studentId: user.id }
  if (user.role === 'ADVISOR') return { advisorId: user.id }
  return {}
}

export function applicationScope(user) {
  if (user.role === 'STUDENT') return { studentId: user.id }
  if (user.role === 'ADVISOR') return { topic: { advisorId: user.id } }
  return {}
}

/** 课题可见范围：学生只看开放课题，导师只看自己发布的课题 */
export function topicScope(user) {
  if (user.role === 'STUDENT') return { status: 'OPEN' }
  if (user.role === 'ADVISOR') return { advisorId: user.id }
  return {}
}
