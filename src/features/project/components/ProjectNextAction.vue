<script setup>
// ── 项目下一步行动指引 ──
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth.js'
import { PROJECT_PHASE, PROJECT_STATUS } from '@/shared/types/dict.js'
import { formatDate } from '@/shared/utils/format.js'

const props = defineProps({
  project: { type: Object, required: true },
})

const emit = defineEmits(['go'])
const auth = useAuthStore()

function isOverdue(milestone) {
  if (!milestone.dueDate) return false
  if (!['PENDING', 'REJECTED'].includes(milestone.status)) return false
  return new Date(milestone.dueDate).getTime() < Date.now()
}

const action = computed(() => {
  const milestones = [...(props.project.milestones || [])].sort(
    (a, b) => new Date(a.dueDate) - new Date(b.dueDate),
  )

  if (props.project.status === 'COMPLETED') {
    return {
      label: '项目已完成',
      detail: '材料已归档，可在「签章归档」中查看归档结论与时间戳。',
      cta: '查看归档',
      tab: 'archive',
      tone: 'done',
    }
  }

  if (auth.canManage) {
    const toReview = milestones.find((item) => item.status === 'SUBMITTED')
    if (toReview) {
      return {
        label: `待批阅：${toReview.name}`,
        detail: `${props.project.student?.name || '学生'} 已提交材料，请及时给出批阅意见。`,
        cta: '去批阅',
        tab: 'process',
        tone: 'wait',
      }
    }
  }

  if (auth.isStudent) {
    const next = milestones.find((item) => ['PENDING', 'REJECTED'].includes(item.status))
    if (next) {
      return {
        label: `${next.status === 'REJECTED' ? '需修改' : '待提交'}：${next.name}`,
        detail: isOverdue(next)
          ? `已超过截止日期（${formatDate(next.dueDate)}），请尽快提交。`
          : `截止 ${formatDate(next.dueDate)}，提交后进入导师批阅。`,
        cta: '去提交',
        tab: 'process',
        tone: isOverdue(next) ? 'warn' : 'wait',
      }
    }
  }

  return {
    label: `当前阶段：${PROJECT_PHASE[props.project.currentPhase].label}`,
    detail: '按周记录指导进展，及时上传阶段材料，避免风险分升高。',
    cta: '查看过程管理',
    tab: 'process',
    tone: 'idle',
  }
})

const progress = computed(() => {
  const list = props.project.milestones || []
  const done = list.filter((item) => item.status === 'APPROVED').length
  return {
    done,
    total: list.length,
    percent: list.length ? Math.round((done / list.length) * 100) : 0,
  }
})
</script>

<template>
  <section class="next-action" :class="action.tone">
    <div class="copy">
      <p class="eyebrow">
        NEXT ACTION
        <span class="status num">{{ PROJECT_STATUS[project.status].label }}</span>
      </p>
      <p class="action-title">{{ action.label }}</p>
      <p class="action-detail">{{ action.detail }}</p>
    </div>

    <div class="side">
      <div class="progress" :aria-label="`里程碑完成 ${progress.done} / ${progress.total}`">
        <span class="progress-track">
          <span class="progress-fill" :style="{ width: `${progress.percent}%` }" />
        </span>
        <span class="progress-text num">{{ progress.done }}/{{ progress.total }}</span>
      </div>
      <el-button size="small" type="primary" @click="emit('go', action.tab)">{{
        action.cta
      }}</el-button>
    </div>
  </section>
</template>

<style scoped>
.next-action {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 16px 20px;
  border: 1px solid var(--line);
  border-left: 3px solid var(--jade-600);
  border-radius: var(--border-radius-base);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}

.next-action.wait {
  border-left-color: var(--amber-600);
}

.next-action.warn {
  border-left-color: var(--clay-600);
}

.next-action.done {
  border-left-color: var(--moss-600);
}

.copy {
  min-width: 0;
}

.eyebrow {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.18em;
  color: var(--text-faint);
}

.status {
  padding: 2px 6px;
  border-radius: 3px;
  background: var(--surface-soft);
  letter-spacing: 0.08em;
}

.action-title {
  margin: 7px 0 0;
  font-size: 14px;
  font-weight: 650;
  color: var(--text-primary);
}

.action-detail {
  margin: 5px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--text-secondary);
}

.side {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-shrink: 0;
}

.progress {
  display: flex;
  align-items: center;
  gap: 8px;
}

.progress-track {
  width: 96px;
  height: 4px;
  border-radius: 2px;
  background: var(--line);
  overflow: hidden;
}

.progress-fill {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--jade-600);
  transition: width 0.3s ease;
}

.progress-text {
  font-size: 10.5px;
  color: var(--text-secondary);
}

@media (max-width: 768px) {
  .next-action {
    flex-direction: column;
    align-items: stretch;
    gap: 14px;
  }

  .side {
    justify-content: space-between;
  }
}

@media (max-width: 640px) {
  /* 窄屏改为上下排，按钮靠左，避开右下角 AI 悬浮球 */
  .side {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .side :deep(.el-button) {
    align-self: flex-start;
  }
}
</style>
