<script setup>
// ── 错误状态：失败原因 + 可重试 ──
defineProps({
  title: { type: String, default: '加载失败' },
  description: { type: String, default: '网络或服务暂时不可用，请稍后重试。' },
  retryText: { type: String, default: '重新加载' },
})

const emit = defineEmits(['retry'])
</script>

<template>
  <div class="error-state" role="alert">
    <div class="art" aria-hidden="true">
      <span class="art-ring" />
      <span class="art-mark">!</span>
    </div>
    <p class="error-title">{{ title }}</p>
    <p v-if="description" class="error-desc">{{ description }}</p>
    <el-button size="small" @click="emit('retry')">{{ retryText }}</el-button>
  </div>
</template>

<style scoped>
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 44px 20px;
  text-align: center;
}

.art {
  position: relative;
  width: 52px;
  height: 52px;
  margin-bottom: 16px;
  display: grid;
  place-items: center;
}

.art-ring {
  position: absolute;
  inset: 0;
  border: 1px solid var(--clay-600);
  border-radius: 50%;
  opacity: 0.35;
}

.art-ring::after {
  content: '';
  position: absolute;
  inset: 9px;
  border: 1px dashed var(--clay-600);
  border-radius: 50%;
  opacity: 0.5;
}

.art-mark {
  position: relative;
  font-family: var(--font-mono);
  font-size: 18px;
  font-weight: 700;
  color: var(--clay-600);
}

.error-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.error-desc {
  max-width: 320px;
  margin: 6px 0 14px;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--text-secondary);
}
</style>
