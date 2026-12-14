<script setup>
// ── 应用外壳：侧边栏导航 + 顶栏 + 通知轮询 ──
import { onMounted, onUnmounted, ref } from 'vue'
import { useNotificationStore } from '@/stores/notification.js'
import ParticleField from '@/shared/components/ParticleField.vue'
import AiCopilot from '@/shared/components/AiCopilot.vue'
import AppSidebar from './AppSidebar.vue'
import AppTopbar from './AppTopbar.vue'
import './layout.css'

const notifications = useNotificationStore()

let timer = null
let glowFrame = 0
const workspaceRef = ref(null)

function handleAmbientMove(event) {
  if (glowFrame) return
  glowFrame = requestAnimationFrame(() => {
    glowFrame = 0
    const element = workspaceRef.value
    if (!element) return
    const rect = element.getBoundingClientRect()
    element.style.setProperty('--mx', `${event.clientX - rect.left}px`)
    element.style.setProperty('--my', `${event.clientY - rect.top}px`)
  })
}

function startPolling() {
  stopPolling()
  timer = setInterval(() => {
    if (!document.hidden) notifications.load()
  }, 60000)
}

function stopPolling() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopPolling()
    return
  }
  notifications.load()
  startPolling()
}

onMounted(async () => {
  await notifications.load()
  startPolling()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  stopPolling()
  cancelAnimationFrame(glowFrame)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<template>
  <div class="shell">
    <a class="skip-link" href="#main-content">跳到主要内容</a>
    <AppSidebar />

    <div ref="workspaceRef" class="workspace" @mousemove="handleAmbientMove">
      <ParticleField class="ambient-field" variant="light" :density="0.00005" :interactive="true" />
      <span class="ambient-scan" aria-hidden="true" />

      <AppTopbar />

      <main id="main-content" class="content" tabindex="-1">
        <router-view v-slot="{ Component, route: currentRoute }">
          <transition name="page" mode="out-in">
            <component :is="Component" :key="currentRoute.path" />
          </transition>
        </router-view>
      </main>

      <footer class="content-foot">
        <span class="foot-brand">THESIS OS</span>
        <span class="foot-note">毕业设计全流程管理 · v1.9.1</span>
      </footer>
    </div>

    <AiCopilot />
  </div>
</template>
