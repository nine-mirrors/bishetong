// ── 分页参数解析 ──
const PRISMA_INT_MAX = 2_147_483_647

function positiveInteger(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(1, Math.floor(parsed)))
}

export function getPagination(query) {
  const pageSize = positiveInteger(query.pageSize, 10, 100)
  // Prisma 的 skip 是 32 位整数，超大页码不能直接透传
  const maxPage = Math.max(1, Math.floor(PRISMA_INT_MAX / pageSize))
  const page = positiveInteger(query.page, 1, maxPage)
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize }
}

/**
 * 从属列表的可选分页：不传 page / pageSize 时保持原来的数组返回，
 * 传入后才分页并返回 { list, total, page, pageSize }，兼容旧前端调用。
 */
export function getOptionalPagination(query) {
  if (query.page === undefined && query.pageSize === undefined) return null
  return getPagination(query)
}
