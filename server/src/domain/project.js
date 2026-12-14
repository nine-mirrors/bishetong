// ── 项目阶段与状态：前后端共享的唯一口径 ──
// 前端通过 vite/vitest 的 @rules 别名只读引用本文件（src/shared/types/dict.js），
// 避免阶段中文名、推进顺序在两端口径漂移。
export const PHASE_ORDER = ['TOPIC', 'PROPOSAL', 'MIDTERM', 'DEFENSE', 'ARCHIVED']

export const PHASE_LABELS = {
  TOPIC: '选题',
  PROPOSAL: '开题',
  MIDTERM: '中期',
  DEFENSE: '答辩',
  ARCHIVED: '已归档',
}

export const PHASE_NEXT = {
  TOPIC: 'PROPOSAL',
  PROPOSAL: 'MIDTERM',
  MIDTERM: 'DEFENSE',
  DEFENSE: 'ARCHIVED',
  ARCHIVED: null,
}

export const ARCHIVED_PHASE = 'ARCHIVED'
export const ARCHIVE_SOURCE_PHASE = PHASE_ORDER[PHASE_ORDER.indexOf(ARCHIVED_PHASE) - 1]

export const PROJECT_STATUS_LABELS = { ACTIVE: '进行中', COMPLETED: '已完成' }

export const APPLICATION_STATUS_LABELS = {
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已驳回',
}
