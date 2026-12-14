<script setup>
// ── 数据看板 · 核心指标卡 ──
import AnimatedNumber from '@/shared/components/AnimatedNumber.vue'

defineProps({
  stats: { type: Array, default: () => [] },
})
</script>

<template>
  <div class="kpi-grid">
    <article v-for="item in stats" :key="item.label" class="kpi">
      <div class="kpi-top">
        <span class="kpi-label">{{ item.label }}</span>
        <span class="kpi-index num">{{ item.index }}</span>
      </div>
      <strong class="kpi-value num"><AnimatedNumber :value="item.value" /></strong>
      <span class="kpi-note">{{ item.note }}</span>
    </article>
  </div>
</template>

<style scoped>
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px 18px 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--border-radius-base);
  box-shadow: var(--shadow-sm);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.kpi:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-base);
}

.kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.kpi-label {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.kpi-index {
  font-size: 9px;
  letter-spacing: 0.1em;
  color: var(--text-faint);
}

.kpi-value {
  font-size: 34px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.03em;
}

.kpi-note {
  font-size: 10.5px;
  color: var(--text-faint);
}

@media (max-width: 640px) {
  .kpi-grid {
    gap: 10px;
    margin-bottom: 12px;
  }

  .kpi {
    padding: 14px;
    gap: 8px;
  }

  .kpi-value {
    font-size: 28px;
  }
}
</style>
