<script setup>
// ── 登录页 · 学生注册弹窗 ──
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

const router = useRouter()
const auth = useAuthStore()
const registerRef = ref(null)
const registering = ref(false)
const form = reactive({ name: '', email: '', password: '', studentNo: '', department: '' })

const rules = {
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' },
  ],
}

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible || !registerRef.value) return
    registerRef.value.clearValidate()
  },
)

async function submit() {
  if (registering.value || !registerRef.value) return
  const valid = await registerRef.value.validate().catch(() => false)
  if (!valid) return

  registering.value = true
  try {
    await auth.register({ ...form })
    ElMessage.success('注册成功，已自动登录')
    emit('update:modelValue', false)
    router.replace('/topics')
  } catch (error) {
    ElMessage.error(error.message)
  } finally {
    registering.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="学生注册"
    width="480px"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form ref="registerRef" :model="form" :rules="rules" label-position="top">
      <el-form-item label="姓名" prop="name">
        <el-input v-model="form.name" maxlength="20" />
      </el-form-item>
      <el-form-item label="邮箱" prop="email">
        <el-input v-model="form.email" placeholder="name@school.edu" />
      </el-form-item>
      <el-form-item label="密码" prop="password">
        <el-input v-model="form.password" type="password" show-password placeholder="至少 6 位" />
      </el-form-item>
      <el-form-item label="学号">
        <el-input v-model="form.studentNo" maxlength="20" />
      </el-form-item>
      <el-form-item label="学院">
        <el-input v-model="form.department" maxlength="30" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :loading="registering" @click="submit">注册并登录</el-button>
    </template>
  </el-dialog>
</template>
