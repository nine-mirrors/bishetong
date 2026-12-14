<script setup>
// ── 应用外壳 · 顶栏（面包屑 / 搜索 / 通知 / 角色） ──
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell, Search } from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth.js'
import { useNotificationStore } from '@/stores/notification.js'
import { ROLE } from '@/shared/types/dict.js'
import { titleFor } from '@/app/pageTitles.js'
import { formatDateTime } from '@/shared/utils/format.js'
import GlobalSearch from '@/features/search/GlobalSearch.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const notifications = useNotificationStore()

const roleMeta = computed(() => ROLE[auth.role] || { label: '未登录', elType: 'info' })
const currentTitle = computed(() => titleFor(route.name))

const now = new Date()
const pad = (value) => String(value).padStart(2, '0')
const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const today = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} · ${weekdays[now.getDay()]}`

const searchVisible = ref(false)

function handleShortcut(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchVisible.value = true
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleShortcut)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleShortcut)
})

function handleNotificationClick(item) {
  notifications.markRead(item.id)
}
</script>

<template>
  <header class="topbar">
    <div class="crumb">
      <span class="crumb-root">工作台</span>
      <span class="crumb-sep">/</span>
      <strong class="crumb-current">{{ currentTitle }}</strong>
    </div>

    <div class="topbar-right">
      <button
        type="button"
        class="search-trigger"
        aria-label="全局搜索"
        @click="searchVisible = true"
      >
        <el-icon><Search /></el-icon>
        <span>搜索</span>
        <kbd class="search-kbd">Ctrl K</kbd>
      </button>

      <span class="topbar-date num">{{ today }}</span>

      <el-popover placement="bottom-end" :width="360" trigger="click">
        <template #reference>
          <button type="button" class="icon-btn" aria-label="通知" aria-haspopup="dialog">
            <el-icon><Bell /></el-icon>
            <span v-if="notifications.unreadCount" class="unread-dot" />
          </button>
        </template>

        <div class="notice">
          <div class="notice-head">
            <div>
              <p class="notice-title">通知</p>
              <p class="notice-sub num">{{ notifications.unreadCount }} UNREAD</p>
            </div>
            <el-button
              link
              type="primary"
              size="small"
              :disabled="notifications.unreadCount === 0"
              @click="notifications.markAllRead()"
            >
              全部已读
            </el-button>
          </div>

          <div v-if="notifications.items.length === 0" class="notice-empty">暂无通知</div>
          <ul v-else class="notice-list">
            <li
              v-for="item in notifications.recent"
              :key="item.id"
              class="notice-item"
              :class="{ unread: !item.isRead }"
            >
              <button type="button" class="notice-hit" @click="handleNotificationClick(item)">
                <span class="notice-item-head">
                  <span class="notice-item-title">{{ item.title }}</span>
                  <span class="notice-time num">{{ formatDateTime(item.createdAt) }}</span>
                </span>
                <span class="notice-content">{{ item.content }}</span>
              </button>
            </li>
          </ul>

          <div class="notice-foot">
            <el-button
              link
              type="primary"
              size="small"
              @click="router.push({ name: 'Notifications' })"
            >
              查看全部通知 →
            </el-button>
          </div>
        </div>
      </el-popover>

      <span class="role-pill">{{ roleMeta.label }}</span>
    </div>

    <GlobalSearch v-model="searchVisible" />
  </header>
</template>
