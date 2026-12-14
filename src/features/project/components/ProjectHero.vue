<script setup>
// ── 项目详情 · 顶部概览与阶段步骤条 ──
import { computed } from 'vue'
import { PHASE_NEXT, PHASE_STEPS, PROJECT_PHASE, PROJECT_STATUS } from '@/shared/types/dict.js'
import { formatDate } from '@/shared/utils/format.js'

const props = defineProps({
  project: { type: Object, required: true },
  canManage: { type: Boolean, default: false },
})

const emit = defineEmits(['advance'])

const phaseIndex = computed(() => PHASE_STEPS.indexOf(props.project.currentPhase))
const nextPhase = computed(() => PHASE_NEXT[props.project.currentPhase])
</script>

<template>
  <section class="hero">
    <div class="hero-head">
      <div class="hero-copy">
        <p class="eyebrow">PROJECT / {{ PROJECT_PHASE[project.currentPhase].label }}</p>
        <h1 class="hero-title">{{ project.title }}</h1>
        <p class="hero-desc">{{ project.topic?.description || '暂无课题简介' }}</p>
      </div>
      <div class="hero-side">
        <el-tag :type="PROJECT_STATUS[project.status].elType" effect="light" size="large">
          {{ PROJECT_STATUS[project.status].label }}
        </el-tag>
        <el-button
          v-if="canManage && nextPhase"
          type="primary"
          size="small"
          @click="emit('advance', nextPhase)"
        >
          推进到{{ PROJECT_PHASE[nextPhase].label }}
        </el-button>
      </div>
    </div>

    <div class="meta-row">
      <div class="meta">
        <span class="meta-label">学生</span>
        <span class="meta-value">
          {{ project.student.name }} · {{ project.student.studentNo || '未填写学号' }}
        </span>
      </div>
      <div class="meta">
        <span class="meta-label">导师</span>
        <span class="meta-value">{{ project.advisor.name }}</span>
      </div>
      <div class="meta">
        <span class="meta-label">立项</span>
        <span class="meta-value num">{{ formatDate(project.startDate || project.createdAt) }}</span>
      </div>
      <div class="meta">
        <span class="meta-label">阶段</span>
        <span class="meta-value">{{ PROJECT_PHASE[project.currentPhase].label }}</span>
      </div>
    </div>

    <el-steps :active="phaseIndex" finish-status="success" align-center class="steps">
      <el-step
        v-for="phase in PHASE_STEPS"
        :key="phase"
        :title="PROJECT_PHASE[phase].label"
      />
    </el-steps>
  </section>
</template>

<style scoped>
.hero {
  padding: 26px 28px 20px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--border-radius-base);
  box-shadow: var(--shadow-sm);
}

.hero-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.hero-title {
  margin: 0;
  font-size: 26px;
  font-weight: 650;
  letter-spacing: -0.015em;
}

.hero-desc {
  max-width: 720px;
  margin: 10px 0 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--text-secondary);
}

.hero-side {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  padding-top: 6px;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 40px;
  margin-top: 22px;
  padding: 16px 0;
  border-top: 1px solid var(--line-soft);
}

.meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.meta-label {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.16em;
  color: var(--text-faint);
}

.meta-value {
  font-size: 12.5px;
  color: var(--text-primary);
}

.steps {
  margin-top: 8px;
}

@media (max-width: 768px) {
  .hero-head {
    flex-direction: column;
  }

  .meta-row {
    gap: 20px;
  }

  .steps :deep(.el-step__title) {
    font-size: 11px;
    line-height: 1.4;
  }

  .steps :deep(.el-step__icon) {
    width: 22px;
    height: 22px;
    font-size: 11px;
  }
}
</style>
