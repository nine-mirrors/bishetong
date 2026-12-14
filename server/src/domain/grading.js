// ── 成绩计算与等级：前后端共享的唯一口径 ──
// 前端 GradePanel 通过 @rules 别名引用，避免权重、等级阈值在两端各写一份。
export const GRADE_WEIGHTS = { advisor: 0.3, reviewer: 0.3, defense: 0.4 }

export const GRADE_LEVELS = [
  { min: 90, label: '优秀' },
  { min: 80, label: '良好' },
  { min: 70, label: '中等' },
  { min: 60, label: '及格' },
  { min: 0, label: '不及格' },
]

export const PLAGIARISM_THRESHOLDS = { warn: 15, danger: 30 }

export function gradeLevel(score) {
  if (score === null || score === undefined) return null
  return GRADE_LEVELS.find((item) => score >= item.min)?.label || null
}

/** 三项评分齐全才计算总评，任一缺失返回 null */
export function computeFinalScore({ advisorScore, reviewerScore, defenseScore }) {
  if (advisorScore === null || advisorScore === undefined) return null
  if (reviewerScore === null || reviewerScore === undefined) return null
  if (defenseScore === null || defenseScore === undefined) return null
  return Number(
    (
      advisorScore * GRADE_WEIGHTS.advisor +
      reviewerScore * GRADE_WEIGHTS.reviewer +
      defenseScore * GRADE_WEIGHTS.defense
    ).toFixed(1),
  )
}

export function plagiarismTone(rate) {
  if (rate === null || rate === undefined) return ''
  if (rate >= PLAGIARISM_THRESHOLDS.danger) return 'danger'
  if (rate >= PLAGIARISM_THRESHOLDS.warn) return 'warning'
  return ''
}
