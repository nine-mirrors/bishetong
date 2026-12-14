// ── 列表页查询状态机 ──
// 统一处理：URL query 回填与同步、分页、关键词防抖、初始加载与前进后退。
// 主题/项目/申请/用户/审计/通知六个列表页共用，避免各自维护一份易漂移的副本。
import { onMounted, onUnmounted, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const PAGE_SIZES = [10, 20, 50]

/**
 * @param {Object} options
 * @param {Object} options.defaults 查询字段默认值，键顺序即 URL 参数顺序
 * @param {Function} options.load 数据加载函数，读取闭包中的 query
 * @param {string[]} [options.keywordKeys] 需要 trim 且参与防抖的字段
 * @param {Object} [options.sanitize] 字段级 URL 值清洗函数
 * @param {number[]} [options.pageSizes] 合法 pageSize 集合
 * @param {boolean} [options.syncPageSize] 是否把 pageSize 写入 URL
 * @param {number} [options.keywordDelay] 关键词防抖毫秒数
 */
export function useListQuery({
  defaults,
  load,
  keywordKeys = [],
  sanitize = {},
  pageSizes = PAGE_SIZES,
  syncPageSize = true,
  keywordDelay = 300,
}) {
  const route = useRoute()
  const router = useRouter()
  const query = reactive({ ...defaults })
  const fields = Object.keys(defaults)
  const defaultPageSize = defaults.pageSize ?? 10
  let timer = null

  function readField(key) {
    const raw = route.query[key]
    const value = raw === undefined ? String(defaults[key] ?? '') : String(raw)
    return sanitize[key] ? sanitize[key](value) : value
  }

  function applyRouteQuery() {
    for (const key of fields) {
      if (key === 'page') {
        query.page = Math.max(1, Number(route.query.page) || 1)
      } else if (key === 'pageSize') {
        const size = Number(route.query.pageSize)
        query.pageSize = pageSizes.includes(size) ? size : defaultPageSize
      } else {
        query[key] = readField(key)
      }
    }
  }

  function querySnapshot() {
    const snapshot = {}
    for (const key of fields) {
      const value = query[key]
      snapshot[key] = keywordKeys.includes(key) ? String(value || '').trim() : value
    }
    return JSON.stringify(snapshot)
  }

  function syncUrl() {
    const next = {}
    for (const key of fields) {
      if (key === 'page') continue
      if (key === 'pageSize') {
        if (syncPageSize && query.pageSize !== defaultPageSize) {
          next.pageSize = String(query.pageSize)
        }
        continue
      }
      const value = keywordKeys.includes(key) ? String(query[key] || '').trim() : query[key]
      if (value) next[key] = String(value)
    }
    if (query.page > 1) next.page = String(query.page)
    router.replace({ query: next }).catch(() => {})
  }

  function reload() {
    return load(query)
  }

  function handleSearch() {
    query.page = 1
    syncUrl()
    reload()
  }

  function handlePageChange(page) {
    query.page = page
    syncUrl()
    reload()
  }

  function handleSizeChange(size) {
    query.pageSize = size
    query.page = 1
    syncUrl()
    reload()
  }

  function handleKeywordInput() {
    if (keywordKeys.length === 0) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(handleSearch, keywordDelay)
  }

  function handleReset() {
    Object.assign(query, defaults)
    syncUrl()
    reload()
  }

  applyRouteQuery()
  onMounted(reload)
  watch(
    () => route.query,
    () => {
      const before = querySnapshot()
      applyRouteQuery()
      if (querySnapshot() !== before) reload()
    },
  )
  onUnmounted(() => {
    if (timer) clearTimeout(timer)
  })

  return {
    query,
    reload,
    syncUrl,
    handleSearch,
    handlePageChange,
    handleSizeChange,
    handleKeywordInput,
    handleReset,
  }
}
