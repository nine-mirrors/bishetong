<script setup>
// ── 项目动态：项目全生命周期操作留痕 ──
import { onMounted, ref } from 'vue'
import { fetchProjectActivity } from '@/shared/api/project.js'
import { ACTION_LABELS, ROLE, TARGET_TYPE_LABELS } from '@/shared/types/dict.js'
import { formatDateTime } from '@/shared/utils/format.js'
import EmptyState from '@/shared/components/EmptyState.vue'
import ErrorState from '@/shared/components/ErrorState.vue'

const props = defineProps({
  projectId: { type: String, required: true },
})

const loading = ref(false)
const loadError = ref('')
const list = ref([])

function tone(action) {
  if (!action) return 'neutral'
  if (action.includes('REJECT') || action.includes('ROLLBACK') || action.includes('REMIND'))
    return 'warn'
  if (action.includes('PUBLISH') || action.includes('ARCHIVE') || action.includes('SIGN'))
    return 'accent'
  if (action.includes('SUBMIT') || action.includes('ISSUE') || action.includes('UPLOAD'))
    return 'primary'
  return 'neutral'
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const result = await fetchProjectActivity(props.projectId)
    list.value = result.list
  } catch (error) {
    list.value = []
    loadError.value = error.message || '项目动态加载失败，请重试。'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="activity-panel">
    <header class="activity-head">
      <div>
        <h2 class="activity-title">项目动态</h2>
        <p class="activity-sub">关键节点与材料操作自动留痕，展示最近 80 条</p>
      </div>
      <el-button size="small" text :loading="loading" @click="load">刷新</el-button>
    </header>

    <div v-loading="loading" class="activity-body">
      <ErrorState
        v-if="loadError && !loading"
        title="项目动态加载失败"
        :description="loadError"
        @retry="load"
      />

      <EmptyState
        v-else-if="!loading && list.length === 0"
        title="暂无操作记录"
        description="任务书、指导记录、材料与成绩相关的操作会在这里留痕。"
      />

      <ol v-else class="timeline">
        <li v-for="item in list" :key="item.id" class="timeline-item">
          <span class="timeline-dot" :class="tone(item.action)" aria-hidden="true" />
          <div class="timeline-body">
            <div class="timeline-row">
              <span class="timeline-action">{{ ACTION_LABELS[item.action] || item.action }}</span>
              <span class="timeline-time num">{{ formatDateTime(item.createdAt) }}</span>
            </div>
            <p class="timeline-meta">
              {{ item.user?.name || '系统' }}
              <span class="dot">·</span>
              {{ ROLE[item.user?.role]?.label || '系统' }}
              <span class="dot">·</span>
              {{ TARGET_TYPE_LABELS[item.targetType] || item.targetType }}
            </p>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.activity-panel {
  border: 1px solid var(--line);
  border-radius: var(--border-radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}

.activity-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 20px;
  border-bottom: 1px solid var(--line-soft);
}

.activity-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--text-primary);
}

.activity-sub {
  margin: 5px 0 0;
  font-size: 11.5px;
  color: var(--text-secondary);
}

.activity-body {
  min-height: 180px;
  padding: 8px 20px 20px;
}

.timeline {
  margin: 0;
  padding: 8px 0 0;
  list-style: none;
}

.timeline-item {
  position: relative;
  display: flex;
  gap: 14px;
  padding: 11px 0 11px 2px;
}

.timeline-item:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 26px;
  bottom: -4px;
  width: 1px;
  background: var(--line);
}

.timeline-dot {
  position: relative;
  z-index: 1;
  flex: none;
  width: 9px;
  height: 9px;
  margin-top: 5px;
  border-radius: 50%;
  background: var(--text-faint);
  box-shadow: 0 0 0 3px var(--surface);
}

.timeline-dot.primary {
  background: var(--jade-600);
}

.timeline-dot.accent {
  background: var(--ink-700);
}

.timeline-dot.warn {
  background: var(--clay-600);
}

.timeline-body {
  flex: 1;
  min-width: 0;
}

.timeline-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.timeline-action {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.timeline-time {
  flex: none;
  font-size: 10.5px;
  color: var(--text-faint);
}

.timeline-meta {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--text-secondary);
}

.timeline-meta .dot {
  margin: 0 4px;
  color: var(--text-faint);
}

@media (max-width: 640px) {
  .activity-head {
    padding: 14px 16px;
  }

  .activity-body {
    padding: 4px 16px 16px;
  }

  .timeline-row {
    flex-direction: column;
    gap: 2px;
  }
}
</style>
