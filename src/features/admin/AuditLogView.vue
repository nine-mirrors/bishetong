<script setup>
// ── 审计日志（教务） ──
import { onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { CopyDocument } from '@element-plus/icons-vue'
import { fetchLogs } from '@/shared/api/log.js'
import { ACTION_LABELS, ACTION_OPTIONS, ROLE, TARGET_TYPE_LABELS } from '@/shared/types/dict.js'
import EmptyState from '@/shared/components/EmptyState.vue'
import ErrorState from '@/shared/components/ErrorState.vue'
import { formatDateTime } from '@/shared/utils/format.js'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const loadError = ref('')
const rows = ref([])
const total = ref(0)
const query = reactive({ action: String(route.query.action || ''), page: 1, pageSize: 20 })

function applyRouteQuery() {
  query.action = String(route.query.action || '')
  query.page = Math.max(1, Number(route.query.page) || 1)
}

function querySnapshot() {
  return JSON.stringify({ action: query.action, page: query.page })
}

function syncUrl() {
  const next = {}
  if (query.action) next.action = query.action
  if (query.page > 1) next.page = String(query.page)
  router.replace({ query: next }).catch(() => {})
}

async function loadLogs() {
  loading.value = true
  loadError.value = ''
  try {
    const result = await fetchLogs(query)
    rows.value = result.list
    total.value = result.total
  } catch (error) {
    rows.value = []
    total.value = 0
    loadError.value = error.message || '审计日志加载失败，请重试。'
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
  syncUrl()
  loadLogs()
}

function handlePageChange(page) {
  query.page = page
  syncUrl()
  loadLogs()
}

// 长 ID 在列表里只展示前 8 位，完整值通过悬停和复制获取
function shortId(id) {
  const value = String(id || '')
  if (!value) return '—'
  return value.length > 12 ? `${value.slice(0, 8)}…` : value
}

async function copyObjectId(id) {
  if (!id) return
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(String(id))
    } else {
      const box = document.createElement('textarea')
      box.value = String(id)
      box.setAttribute('readonly', '')
      box.style.position = 'fixed'
      box.style.opacity = '0'
      document.body.appendChild(box)
      box.select()
      document.execCommand('copy')
      document.body.removeChild(box)
    }
    ElMessage.success('对象 ID 已复制')
  } catch {
    ElMessage.error('复制失败，请手动复制')
  }
}

applyRouteQuery()
onMounted(loadLogs)

watch(
  () => route.query,
  () => {
    const before = querySnapshot()
    applyRouteQuery()
    if (querySnapshot() !== before) loadLogs()
  },
)
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <p class="eyebrow">AUDIT TRAIL</p>
        <h1 class="page-title">审计日志</h1>
        <p class="page-sub">记录申请、批阅、用户与催办等关键操作，用于追责与问题回溯。</p>
      </div>
      <div class="page-head-actions">
        <span class="head-meta num">{{ total }} EVENTS</span>
      </div>
    </header>

    <div class="toolbar">
      <el-select
        v-model="query.action"
        class="filter"
        placeholder="全部动作"
        aria-label="按操作类型筛选"
        @change="handleSearch"
      >
        <el-option
          v-for="item in ACTION_OPTIONS"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
      <el-button @click="handleSearch">刷新</el-button>
      <div class="toolbar-spacer" />
      <span class="toolbar-meta">按时间倒序</span>
    </div>

    <section class="panel">
      <div class="panel-head">
        <div class="panel-title">
          <h2 class="section-title">操作记录</h2>
          <span class="panel-count num">{{ total }} ITEMS</span>
        </div>
        <span class="panel-note">只读，不可编辑 · 点击 ID 复制</span>
      </div>

      <div v-if="loadError && !loading" class="state-wrap">
        <ErrorState title="审计日志加载失败" :description="loadError" @retry="loadLogs" />
      </div>

      <div v-show="!loadError" class="table-wrap">
        <el-table v-loading="loading" :data="rows" empty-text="暂无操作记录">
          <template #empty>
            <EmptyState title="暂无操作记录" description="系统产生业务操作后，这里会自动留痕。" />
          </template>
          <el-table-column label="时间" width="170">
            <template #default="{ row }">
              <span class="date num">{{ formatDateTime(row.createdAt) }}</span>
            </template>
          </el-table-column>

          <el-table-column label="操作人" width="160">
            <template #default="{ row }">
              <div class="cell-main">{{ row.user?.name || '已删除用户' }}</div>
              <div class="cell-sub">{{ ROLE[row.user?.role]?.label || '—' }}</div>
            </template>
          </el-table-column>

          <el-table-column label="动作" min-width="180">
            <template #default="{ row }">
              <span class="action">
                <span class="action-dot" />
                {{ ACTION_LABELS[row.action] || row.action }}
              </span>
            </template>
          </el-table-column>

          <el-table-column label="对象" width="140">
            <template #default="{ row }">
              {{ TARGET_TYPE_LABELS[row.targetType] || row.targetType }}
            </template>
          </el-table-column>

          <el-table-column label="对象 ID" min-width="180">
            <template #default="{ row }">
              <el-tooltip
                v-if="row.targetId"
                :content="row.targetId"
                placement="top"
                :show-after="300"
              >
                <button
                  type="button"
                  class="id-button num"
                  :aria-label="`复制对象 ID：${row.targetId}`"
                  @click="copyObjectId(row.targetId)"
                >
                  <span>{{ shortId(row.targetId) }}</span>
                  <el-icon class="id-copy" aria-hidden="true"><CopyDocument /></el-icon>
                </button>
              </el-tooltip>
              <span v-else class="cell-sub">—</span>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div v-show="!loadError" v-loading="loading" class="mobile-list">
        <article v-for="row in rows" :key="row.id" class="log-card">
          <div class="log-card-head">
            <span class="action">
              <span class="action-dot" />
              {{ ACTION_LABELS[row.action] || row.action }}
            </span>
            <span class="date num">{{ formatDateTime(row.createdAt) }}</span>
          </div>
          <p class="cell-sub">
            {{ row.user?.name || '已删除用户' }} · {{ ROLE[row.user?.role]?.label || '—' }} ·
            {{ TARGET_TYPE_LABELS[row.targetType] || row.targetType }}
          </p>
          <p v-if="row.targetId" class="object-id num">
            <span class="id-label">对象 ID</span>
            <button
              type="button"
              class="id-button"
              :aria-label="`复制对象 ID：${row.targetId}`"
              @click="copyObjectId(row.targetId)"
            >
              {{ shortId(row.targetId) }}
              <el-icon class="id-copy" aria-hidden="true"><CopyDocument /></el-icon>
            </button>
          </p>
        </article>
        <EmptyState
          v-if="!loading && rows.length === 0"
          title="暂无操作记录"
          description="系统产生业务操作后，这里会自动留痕。"
        />
      </div>

      <div v-if="!loadError" class="panel-foot">
        <el-pagination
          background
          layout="total, prev, pager, next"
          :total="total"
          :current-page="query.page"
          :page-size="query.pageSize"
          @current-change="handlePageChange"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.head-meta,
.toolbar-meta {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--text-faint);
}

.filter {
  width: 180px;
}

.panel-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.panel-count {
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--text-faint);
}

.panel-note {
  font-size: 10.5px;
  color: var(--text-faint);
}

.table-wrap {
  padding: 0 20px;
}

.panel-foot {
  display: flex;
  justify-content: flex-end;
  padding: 16px 20px;
  border-top: 1px solid var(--line-soft);
}

.cell-main {
  font-size: 13px;
  color: var(--text-primary);
}

.cell-sub {
  margin-top: 2px;
  font-size: 11px;
  color: var(--text-faint);
}

.date {
  font-size: 11px;
  color: var(--text-secondary);
}

.action {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text-primary);
}

.action-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--jade-500);
}

.object-id {
  font-size: 10.5px;
  color: var(--text-faint);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.id-button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 2px 4px;
  margin: -2px -4px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-faint);
  cursor: pointer;
  transition:
    color 0.16s ease,
    border-color 0.16s ease,
    background 0.16s ease;
}

.id-button:hover,
.id-button:focus-visible {
  border-color: var(--line);
  background: var(--jade-100);
  color: var(--jade-700);
}

.id-button:focus-visible {
  outline: none;
}

.id-copy {
  font-size: 11px;
  opacity: 0.35;
  transition: opacity 0.16s ease;
}

.id-button:hover .id-copy,
.id-button:focus-visible .id-copy {
  opacity: 1;
}

.id-label {
  margin-right: 4px;
  font-family: var(--font-sans);
  color: var(--text-faint);
}

.state-wrap {
  padding: 8px 0 20px;
}

.mobile-list {
  display: none;
  padding: 0 16px;
}

.log-card {
  padding: 14px 4px;
  border-bottom: 1px solid var(--line-soft);
}

.log-card:last-of-type {
  border-bottom: none;
}

.log-card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.log-card .object-id {
  margin: 6px 0 0;
}

@media (max-width: 768px) {
  .filter {
    width: 100%;
  }

  .table-wrap {
    display: none;
  }

  .mobile-list {
    display: block;
  }

  .panel-foot {
    justify-content: center;
    padding: 12px;
  }

  .panel-foot :deep(.el-pagination__total) {
    display: none;
  }
}
</style>
