<script setup>
// ── 应用外壳 · 侧边栏导航 ──
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import {
  Bell,
  Close,
  Collection,
  DataAnalysis,
  Document,
  Expand,
  House,
  Key,
  SwitchButton,
  Tickets,
  Trophy,
  User,
  UserFilled,
  View,
} from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth.js'
import { useNotificationStore } from '@/stores/notification.js'
import { ROLE } from '@/shared/types/dict.js'
import PasswordDialog from '@/features/auth/PasswordDialog.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const notifications = useNotificationStore()

const roleMeta = computed(() => ROLE[auth.role] || { label: '未登录', elType: 'info' })
const initials = computed(() => (auth.user?.name || '未登录').slice(0, 1))

const navSections = computed(() => {
  const workflow = [
    { name: 'Topics', label: '课题中心', icon: House },
    { name: 'Projects', label: auth.canManage ? '学生项目' : '我的项目', icon: Collection },
    { name: 'Applications', label: auth.canManage ? '申请审核' : '我的申请', icon: Document },
    { name: 'Notifications', label: '通知中心', icon: Bell },
    { name: 'Profile', label: '个人中心', icon: UserFilled },
  ]
  if (auth.canManage) {
    workflow.push({ name: 'Dashboard', label: '数据看板', icon: DataAnalysis })
  }
  if (auth.isAdvisor) {
    workflow.push({ name: 'MyBlindReviews', label: '盲审评阅', icon: View })
  }
  if (auth.isAdmin) {
    workflow.push({ name: 'AdminBlindReviews', label: '盲审抽检', icon: View })
  }
  workflow.push({ name: 'ExcellentHall', label: '优秀论文', icon: Trophy })

  const sections = [{ label: 'WORKFLOW', items: workflow }]
  if (auth.isAdmin) {
    sections.push({
      label: 'ADMIN',
      items: [
        { name: 'AdminUsers', label: '用户管理', icon: User },
        { name: 'AdminLogs', label: '审计日志', icon: Tickets },
        { name: 'AdminExcellent', label: '论文评选', icon: Trophy },
      ],
    })
  }
  return sections
})

function isActive(name) {
  if (name === 'Projects') return route.name === 'Projects' || route.name === 'ProjectDetail'
  return route.name === name
}

const navOpen = ref(false)
const passwordVisible = ref(false)

function handleShortcut(event) {
  if (event.key === 'Escape' && navOpen.value) {
    navOpen.value = false
  }
}

watch(navOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})

watch(
  () => route.fullPath,
  () => {
    navOpen.value = false
  },
)

onMounted(() => {
  window.addEventListener('keydown', handleShortcut)
})

onUnmounted(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', handleShortcut)
})

async function handleLogout() {
  try {
    await ElMessageBox.confirm('确定退出当前账号吗？', '退出登录', { type: 'warning' })
  } catch {
    return
  }
  notifications.reset()
  auth.logout()
  router.replace({ name: 'Login' })
}
</script>

<template>
  <aside class="sidebar">
    <div class="brand">
      <button
        type="button"
        class="nav-toggle"
        aria-label="打开导航菜单"
        :aria-expanded="navOpen"
        aria-controls="sidebar-drawer"
        @click="navOpen = true"
      >
        <el-icon><Expand /></el-icon>
      </button>
      <span class="brand-mark">T</span>
      <div class="brand-copy">
        <strong>毕设通</strong>
        <span>THESIS OS</span>
      </div>
    </div>

    <div id="sidebar-drawer" class="drawer" :class="{ 'is-open': navOpen }">
      <div class="drawer-head">
        <span class="drawer-title">导航</span>
        <button
          type="button"
          class="drawer-close"
          aria-label="关闭导航菜单"
          @click="navOpen = false"
        >
          <el-icon><Close /></el-icon>
        </button>
      </div>

      <nav class="nav" aria-label="主导航">
        <template v-for="section in navSections" :key="section.label">
          <p class="nav-label">{{ section.label }}</p>
          <button
            v-for="item in section.items"
            :key="item.name"
            type="button"
            class="nav-item"
            :class="{ active: isActive(item.name) }"
            :aria-current="isActive(item.name) ? 'page' : undefined"
            @click="router.push({ name: item.name })"
          >
            <el-icon class="nav-icon"><component :is="item.icon" /></el-icon>
            <span class="nav-text">{{ item.label }}</span>
          </button>
        </template>
      </nav>

      <div class="sidebar-note">
        <div class="note-status">
          <span class="status-dot" />
          <span>SYSTEM ONLINE</span>
        </div>
        <span class="note-label">CURRENT TERM</span>
        <p class="note-title">2027 届毕业设计</p>
        <p class="note-desc">选题 · 开题 · 中期 · 答辩 · 归档</p>
      </div>

      <div class="sidebar-foot">
        <div class="user-block">
          <button
            type="button"
            class="user-profile-link"
            title="进入个人中心"
            aria-label="进入个人中心"
            @click="router.push({ name: 'Profile' })"
          >
            <span class="avatar">{{ initials }}</span>
            <span class="user-meta">
              <strong>{{ auth.user?.name || '未登录' }}</strong>
              <span>{{ roleMeta.label }}</span>
            </span>
          </button>
          <button
            type="button"
            class="logout"
            title="修改密码"
            aria-label="修改密码"
            @click="passwordVisible = true"
          >
            <el-icon><Key /></el-icon>
          </button>
          <button
            type="button"
            class="logout"
            title="退出登录"
            aria-label="退出登录"
            @click="handleLogout"
          >
            <el-icon><SwitchButton /></el-icon>
          </button>
        </div>
      </div>
    </div>

    <PasswordDialog v-model="passwordVisible" />
  </aside>

  <div v-if="navOpen" class="nav-scrim" aria-hidden="true" @click="navOpen = false" />
</template>
