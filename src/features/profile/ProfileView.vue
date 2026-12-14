<script setup>
// ── 个人中心：账号资料维护 + 修改密码入口 ──
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Key, User } from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth.js'
import { updateProfileApi } from '@/shared/api/auth.js'
import { ROLE } from '@/shared/types/dict.js'
import { formatDateTime } from '@/shared/utils/format.js'
import PasswordDialog from '@/features/auth/PasswordDialog.vue'
import ErrorState from '@/shared/components/ErrorState.vue'

const auth = useAuthStore()
const formRef = ref(null)
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const passwordVisible = ref(false)

const form = reactive({ name: '', department: '', studentNo: '' })
const original = reactive({ name: '', department: '', studentNo: '' })

const rules = {
  name: [
    { required: true, message: '请输入姓名', trigger: 'blur' },
    { max: 30, message: '姓名不能超过 30 个字符', trigger: 'blur' },
  ],
  department: [{ max: 100, message: '院系不能超过 100 个字符', trigger: 'blur' }],
  studentNo: [{ max: 30, message: '学号不能超过 30 个字符', trigger: 'blur' }],
}

const roleMeta = () => ROLE[auth.role] || { label: '用户' }
const displayName = () => form.name || auth.user?.name || '未命名用户'

function fillForm(user) {
  form.name = user?.name || ''
  form.department = user?.department || ''
  form.studentNo = user?.studentNo || ''
  original.name = form.name
  original.department = form.department
  original.studentNo = form.studentNo
}

const dirty = () =>
  form.name.trim() !== original.name ||
  form.department.trim() !== original.department ||
  form.studentNo.trim() !== original.studentNo

async function loadProfile() {
  loading.value = true
  loadError.value = ''
  try {
    const user = await auth.loadMe()
    fillForm(user)
  } catch (error) {
    loadError.value = error.message || '个人资料加载失败'
  } finally {
    loading.value = false
  }
}

function resetForm() {
  form.name = original.name
  form.department = original.department
  form.studentNo = original.studentNo
  formRef.value?.clearValidate()
}

async function saveProfile() {
  if (!formRef.value || saving.value) return
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  if (!dirty()) {
    ElMessage.info('资料没有变化')
    return
  }

  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      department: form.department.trim(),
    }
    if (auth.isStudent) payload.studentNo = form.studentNo.trim()
    const user = await updateProfileApi(payload)
    auth.setUser(user)
    fillForm(user)
    ElMessage.success('个人资料已保存')
  } catch (error) {
    ElMessage.error(error.message || '保存失败，请稍后重试')
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  // 优先使用路由守卫已加载的用户信息，避免进入页面时出现空表单
  if (auth.user) fillForm(auth.user)
  loadProfile()
})
</script>

<template>
  <div class="page profile-page">
    <header class="page-head">
      <div>
        <p class="eyebrow">MY ACCOUNT</p>
        <h1 class="page-title">个人中心</h1>
        <p class="page-sub">维护自己的账号资料与登录密码；邮箱、角色和账号状态由教务统一管理。</p>
      </div>
    </header>

    <div v-if="loadError && !auth.user" class="panel">
      <ErrorState title="资料加载失败" :description="loadError" @retry="loadProfile" />
    </div>

    <div v-if="loadError && auth.user" class="refresh-error" role="alert">
      <span>资料刷新失败，当前显示上次保存的内容：{{ loadError }}</span>
      <el-button link type="primary" :loading="loading" @click="loadProfile">重新加载</el-button>
    </div>

    <div v-if="auth.user" v-loading="loading" class="profile-grid">
      <aside class="panel identity-card">
        <span class="identity-avatar">{{ displayName().slice(0, 1) }}</span>
        <h2>{{ displayName() }}</h2>
        <p class="identity-role">{{ roleMeta().label }}</p>
        <dl class="identity-meta">
          <div>
            <dt>邮箱</dt>
            <dd>{{ auth.user?.email || '-' }}</dd>
          </div>
          <div v-if="auth.isStudent">
            <dt>学号</dt>
            <dd>{{ auth.user?.studentNo || '尚未填写' }}</dd>
          </div>
          <div>
            <dt>院系</dt>
            <dd>{{ auth.user?.department || '尚未填写' }}</dd>
          </div>
          <div>
            <dt>注册时间</dt>
            <dd class="num">{{ formatDateTime(auth.user?.createdAt) }}</dd>
          </div>
        </dl>
      </aside>

      <section class="panel form-panel">
        <div class="panel-head">
          <div class="panel-title">
            <el-icon><User /></el-icon>
            <h2 class="section-title">基本资料</h2>
          </div>
          <span class="panel-note">保存后立即同步到全站</span>
        </div>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          class="profile-form"
          @submit.prevent
        >
          <div class="form-grid">
            <el-form-item label="姓名" prop="name">
              <el-input v-model="form.name" maxlength="30" show-word-limit placeholder="请输入姓名" />
            </el-form-item>
            <el-form-item label="院系" prop="department">
              <el-input
                v-model="form.department"
                maxlength="100"
                show-word-limit
                placeholder="例如：计算机与软件学院"
              />
            </el-form-item>
            <el-form-item v-if="auth.isStudent" label="学号" prop="studentNo">
              <el-input
                v-model="form.studentNo"
                maxlength="30"
                show-word-limit
                placeholder="请输入学号"
              />
            </el-form-item>
            <el-form-item label="邮箱">
              <el-input :model-value="auth.user?.email || ''" disabled />
              <p class="field-hint">邮箱是登录账号，如需修改请联系教务。</p>
            </el-form-item>
            <el-form-item label="账号角色">
              <el-input :model-value="roleMeta().label" disabled />
            </el-form-item>
          </div>

          <div class="form-actions">
            <el-button :disabled="saving" @click="resetForm">还原</el-button>
            <el-button type="primary" :loading="saving" @click="saveProfile">保存资料</el-button>
          </div>
        </el-form>

        <div class="security-row">
          <div class="security-icon"><el-icon><Key /></el-icon></div>
          <div class="security-copy">
            <strong>登录密码</strong>
            <span>修改成功后会退出当前账号，需要使用新密码重新登录。</span>
          </div>
          <el-button @click="passwordVisible = true">修改密码</el-button>
        </div>
      </section>
    </div>

    <PasswordDialog v-model="passwordVisible" />
  </div>
</template>

<style scoped>
.refresh-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  padding: 10px 14px;
  border: 1px solid var(--amber-600);
  border-radius: 4px;
  background: var(--amber-100);
  color: var(--amber-600);
  font-size: 12px;
  line-height: 1.6;
}

.profile-grid {
  display: grid;
  grid-template-columns: minmax(240px, 320px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.identity-card {
  padding: 28px 24px 20px;
  text-align: center;
}

.identity-avatar {
  width: 72px;
  height: 72px;
  display: grid;
  place-items: center;
  margin: 0 auto 14px;
  border: 1px solid var(--jade-300);
  border-radius: 50%;
  background: var(--jade-100);
  color: var(--jade-700);
  font-size: 28px;
  font-weight: 650;
}

.identity-card h2 {
  margin: 0;
  font-size: 20px;
}

.identity-role {
  display: inline-block;
  margin: 8px 0 20px;
  padding: 3px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--jade-700);
  background: var(--surface-soft);
  font-size: 11px;
}

.identity-meta {
  margin: 0;
  padding-top: 14px;
  border-top: 1px solid var(--line-soft);
  text-align: left;
}

.identity-meta > div {
  padding: 9px 0;
}

.identity-meta dt {
  margin-bottom: 3px;
  font-size: 10.5px;
  color: var(--text-faint);
}

.identity-meta dd {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-regular);
  overflow-wrap: anywhere;
}

.form-panel {
  padding: 20px 24px 24px;
}

.panel-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.profile-form {
  margin-top: 20px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 18px;
}

.field-hint {
  margin: 5px 0 0;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--text-faint);
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 4px;
}

.security-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 26px;
  padding: 18px 0 0;
  border-top: 1px solid var(--line-soft);
}

.security-icon {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  border: 1px solid var(--line);
  border-radius: 4px;
  color: var(--text-secondary);
}

.security-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.security-copy strong {
  font-size: 13px;
}

.security-copy span {
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--text-secondary);
}

@media (max-width: 900px) {
  .profile-grid {
    grid-template-columns: 1fr;
  }

  .identity-card {
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: 16px;
    text-align: left;
  }

  .identity-avatar {
    grid-row: span 2;
    margin: 0;
  }

  .identity-role {
    justify-self: start;
    margin: 4px 0 0;
  }

  .identity-meta {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 18px;
    margin-top: 16px;
  }
}

@media (max-width: 640px) {
  .refresh-error {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .form-panel {
    padding: 18px 16px;
  }

  .form-grid,
  .identity-meta {
    grid-template-columns: 1fr;
  }

  .security-row {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .security-row .el-button {
    margin-left: 48px;
  }
}
</style>
