<script setup>
// ── 登录页 ──
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import LoginBrandPanel from './LoginBrandPanel.vue'
import RegisterDialog from './RegisterDialog.vue'
import './login.css'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const formRef = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const registerVisible = ref(false)

const form = reactive({ email: '', password: '' })

const rules = {
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' },
  ],
}

const demoAccounts = [
  { role: '学生', code: 'STUDENT', email: 'student@demo.edu' },
  { role: '导师', code: 'ADVISOR', email: 'advisor@demo.edu' },
  { role: '导师 · 盲审', code: 'ADVISOR', email: 'advisor2@demo.edu' },
  { role: '教务', code: 'ADMIN', email: 'admin@demo.edu' },
]

async function handleSubmit() {
  if (loading.value || !formRef.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  errorMessage.value = ''
  try {
    await auth.login({ email: form.email, password: form.password })
    const redirect = route.query.redirect
    router.replace(typeof redirect === 'string' ? redirect : '/topics')
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    loading.value = false
  }
}

function fillDemo(email) {
  form.email = email
  form.password = '123456'
  errorMessage.value = ''
}

function openRegister() {
  registerVisible.value = true
}
</script>

<template>
  <div class="login-page">
    <LoginBrandPanel />

    <section class="form-panel">
      <div class="form-inner">
        <p class="eyebrow">SIGN IN</p>
        <h2 class="form-title">登录工作台</h2>
        <p class="form-sub">使用学校邮箱继续</p>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          class="login-form"
          @keyup.enter="handleSubmit"
        >
          <el-form-item label="邮箱" prop="email">
            <el-input v-model="form.email" placeholder="name@school.edu" autocomplete="username" />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              show-password
              placeholder="至少 6 位"
              autocomplete="current-password"
            />
          </el-form-item>

          <p v-if="errorMessage" class="error" role="alert" aria-live="polite">
            {{ errorMessage }}
          </p>

          <el-button class="submit" type="primary" :loading="loading" @click="handleSubmit">
            登录
          </el-button>
        </el-form>

        <div class="switch">
          <span>还没有账号？</span>
          <el-button link type="primary" size="small" @click="openRegister">学生注册</el-button>
        </div>

        <div class="demo">
          <div class="demo-head">
            <span>DEMO ACCOUNTS</span>
            <span class="demo-hint">密码均为 123456</span>
          </div>
          <button
            v-for="item in demoAccounts"
            :key="item.email"
            type="button"
            class="demo-item"
            @click="fillDemo(item.email)"
          >
            <span class="demo-code">{{ item.code }}</span>
            <span class="demo-role">{{ item.role }}</span>
            <span class="demo-email">{{ item.email }}</span>
            <span class="demo-arrow">→</span>
          </button>
        </div>
      </div>

      <p class="form-foot">THESIS OS · 毕业设计全流程管理</p>
    </section>

    <RegisterDialog v-model="registerVisible" />
  </div>
</template>
