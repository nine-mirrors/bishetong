<script setup>
// ── 课题中心 · 发布课题弹窗 ──
import { reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { createTopic, fetchTopicAdvisors } from '@/shared/api/topic.js'
import { useAuthStore } from '@/stores/auth.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'created'])

const auth = useAuthStore()
const createRef = ref(null)
const creating = ref(false)
const advisors = ref([])
const advisorsLoading = ref(false)
const form = reactive({ title: '', description: '', capacity: 1, advisorId: '' })

const rules = {
  title: [{ required: true, message: '请输入课题名称', trigger: 'blur' }],
  description: [{ required: true, message: '请输入课题简介', trigger: 'blur' }],
  capacity: [{ required: true, message: '请设置名额', trigger: 'change' }],
  advisorId: [{ required: true, message: '请选择课题归属导师', trigger: 'change' }],
}

function reset() {
  form.title = ''
  form.description = ''
  form.capacity = 1
  form.advisorId = ''
}

async function loadAdvisors() {
  if (!auth.isAdmin) return
  advisorsLoading.value = true
  try {
    advisors.value = await fetchTopicAdvisors()
    if (advisors.value.length === 0) {
      ElMessage.warning('暂无可用导师，请先在用户管理中创建导师账号')
    }
  } catch (error) {
    ElMessage.error(error.message)
  } finally {
    advisorsLoading.value = false
  }
}

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    reset()
    loadAdvisors()
  },
)

async function submit() {
  if (!createRef.value) return
  const valid = await createRef.value.validate().catch(() => false)
  if (!valid) return

  creating.value = true
  try {
    await createTopic({
      title: form.title,
      description: form.description,
      capacity: form.capacity,
      ...(auth.isAdmin ? { advisorId: form.advisorId } : {}),
    })
    ElMessage.success('课题已发布')
    emit('update:modelValue', false)
    emit('created')
  } catch (error) {
    ElMessage.error(error.message)
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="发布课题"
    width="560px"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form ref="createRef" :model="form" :rules="rules" label-position="top">
      <el-form-item label="课题名称" prop="title">
        <el-input v-model="form.title" maxlength="80" show-word-limit />
      </el-form-item>
      <el-form-item label="课题简介" prop="description">
        <el-input
          v-model="form.description"
          type="textarea"
          :rows="4"
          maxlength="500"
          show-word-limit
          placeholder="研究内容、预期成果、对学生的要求"
        />
      </el-form-item>
      <el-form-item v-if="auth.isAdmin" label="归属导师" prop="advisorId">
        <el-select
          v-model="form.advisorId"
          :loading="advisorsLoading"
          placeholder="请选择课题归属导师"
          style="width: 100%"
        >
          <el-option
            v-for="advisor in advisors"
            :key="advisor.id"
            :label="advisor.department ? `${advisor.name} · ${advisor.department}` : advisor.name"
            :value="advisor.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="名额" prop="capacity">
        <el-input-number v-model="form.capacity" :min="1" :max="5" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :loading="creating" @click="submit">发布</el-button>
    </template>
  </el-dialog>
</template>
