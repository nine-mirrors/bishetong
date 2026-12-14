<script setup>
// ── 数据看板 · 高风险项目 TOP 5 ──
import { RISK_LEVEL } from '@/shared/types/dict.js'

defineProps({
  projects: { type: Array, default: () => [] },
})

const emit = defineEmits(['select'])

function riskColor(level) {
  return RISK_LEVEL[level].color
}
</script>

<template>
  <section class="panel">
    <div class="panel-head">
      <div class="panel-title">
        <h2 class="section-title">高风险项目</h2>
        <span class="panel-count num">TOP 5</span>
      </div>
      <span class="panel-note">按风险分倒序</span>
    </div>
    <div class="table-wrap">
      <el-table :data="projects" empty-text="暂无项目">
        <el-table-column label="项目" min-width="300">
          <template #default="{ row }">
            <button type="button" class="project-link" @click="emit('select', row.projectId)">
              {{ row.title }}
            </button>
          </template>
        </el-table-column>
        <el-table-column prop="student" label="学生" width="130" />
        <el-table-column label="风险分" width="120">
          <template #default="{ row }">
            <span class="risk-score num" :style="{ color: riskColor(row.level) }">
              {{ row.score }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="等级" width="110">
          <template #default="{ row }">
            <el-tag :type="RISK_LEVEL[row.level].elType" effect="light">{{ row.levelLabel }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="" width="90" align="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="emit('select', row.projectId)">
              查看 →
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <ul class="risk-cards">
      <li v-for="row in projects" :key="row.projectId" class="risk-card">
        <button type="button" class="risk-card-hit" @click="emit('select', row.projectId)">
          <span class="risk-card-title">{{ row.title }}</span>
          <span class="risk-card-meta">
            <span>{{ row.student || '—' }}</span>
            <span class="risk-score num" :style="{ color: riskColor(row.level) }">
              {{ row.score }} · {{ row.levelLabel }}
            </span>
          </span>
        </button>
      </li>
      <li v-if="!projects.length" class="risk-card-empty">暂无高风险项目</li>
    </ul>
  </section>
</template>

<style scoped>
.table-wrap {
  padding: 0 20px 8px;
}

.project-link {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  cursor: pointer;
  text-align: left;
}

.project-link:hover {
  color: var(--jade-600);
}

.risk-score {
  font-size: 15px;
  font-weight: 700;
}

.risk-cards {
  display: none;
  list-style: none;
  margin: 0;
  padding: 0 16px 16px;
}

.risk-card-hit {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--line-soft);
  border-radius: var(--border-radius-base);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.risk-card-hit:hover {
  border-color: var(--jade-300);
  background: var(--surface-soft);
}

.risk-card-hit:focus-visible {
  outline: 2px solid var(--jade-500);
  outline-offset: 2px;
}

.risk-card-title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--text-primary);
}

.risk-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11.5px;
  color: var(--text-secondary);
}

.risk-card-empty {
  padding: 16px;
  font-size: 12px;
  color: var(--text-faint);
  text-align: center;
}

@media (max-width: 768px) {
  .table-wrap {
    display: none;
  }

  .risk-cards {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
}
</style>
