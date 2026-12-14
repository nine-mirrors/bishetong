<script setup>
// ── 项目详情 · 成绩录入弹窗 ──
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { saveGrade } from '@/shared/api/project.js'
import {
  GRADE_WEIGHTS,
  PLAGIARISM_THRESHOLDS,
  computeFinalScore,
  gradeLevel,
  plagiarismTone,
} from '@rules/grading.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  projectId: { type: String, required: true },
  grade: { type: Object, default: null },
})

const emit = defineEmits(['update:modelValue', 'saved'])

const saving = ref(false)
const form = reactive({
  advisorScore: null,
  reviewerScore: null,
  defenseScore: null,
  plagiarismRate: null,
  defenseGroup: '',
  defenseLocation: '',
  defenseAt: '',
})

function fillForm() {
  form.advisorScore = props.grade?.advisorScore ?? null
  form.reviewerScore = props.grade?.reviewerScore ?? null
  form.defenseScore = props.grade?.defenseScore ?? null
  form.plagiarismRate = props.grade?.plagiarismRate ?? null
  form.defenseGroup = props.grade?.defenseGroup || ''
  form.defenseLocation = props.grade?.defenseLocation || ''
  form.defenseAt = props.grade?.defenseAt
    ? new Date(props.grade.defenseAt).toISOString().slice(0, 19)
    : ''
}

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) fillForm()
  },
)

const weights = {
  advisor: `${GRADE_WEIGHTS.advisor * 100}%`,
  reviewer: `${GRADE_WEIGHTS.reviewer * 100}%`,
  defense: `${GRADE_WEIGHTS.defense * 100}%`,
}

const previewFinal = computed(() =>
  computeFinalScore({
    advisorScore: form.advisorScore,
    reviewerScore: form.reviewerScore,
    defenseScore: form.defenseScore,
  }),
)

const previewLevel = computed(() => gradeLevel(previewFinal.value) || '')

const formPlagiarismTone = computed(() => plagiarismTone(form.plagiarismRate))
const formPlagiarismHint = computed(() => {
  if (formPlagiarismTone.value === 'danger') {
    return `超过 ${PLAGIARISM_THRESHOLDS.danger}%，通常需要整改后重新查重`
  }
  if (formPlagiarismTone.value === 'warning') {
    return `超过 ${PLAGIARISM_THRESHOLDS.warn}%，请确认是否在学校允许范围内`
  }
  return ''
})

async function submit() {
  const { advisorScore, reviewerScore, defenseScore } = form
  if (advisorScore === null || reviewerScore === null || defenseScore === null) {
    ElMessage.warning('请先填写导师、评阅、答辩三项评分')
    return
  }
  const invalid = [advisorScore, reviewerScore, defenseScore].some(
    (score) => score < 0 || score > 100,
  )
  if (invalid) {
    ElMessage.warning('评分需在 0 - 100 之间')
    return
  }
  saving.value = true
  try {
    await saveGrade(props.projectId, {
      advisorScore,
      reviewerScore,
      defenseScore,
      plagiarismRate: form.plagiarismRate,
      defenseGroup: form.defenseGroup,
      defenseLocation: form.defenseLocation,
      defenseAt: form.defenseAt || null,
    })
    ElMessage.success('成绩已保存')
    emit('update:modelValue', false)
    emit('saved')
  } catch (error) {
    ElMessage.error(error.message)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="录入评阅与成绩"
    width="680px"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form label-position="top">
      <div class="form-grid cols-3">
        <el-form-item :label="`导师评分（${weights.advisor}）`">
          <el-input-number
            v-model="form.advisorScore"
            :min="0"
            :max="100"
            :precision="1"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item :label="`评阅评分（${weights.reviewer}）`">
          <el-input-number
            v-model="form.reviewerScore"
            :min="0"
            :max="100"
            :precision="1"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item :label="`答辩评分（${weights.defense}）`">
          <el-input-number
            v-model="form.defenseScore"
            :min="0"
            :max="100"
            :precision="1"
            controls-position="right"
          />
        </el-form-item>
      </div>

      <div class="preview">
        <span class="preview-label">自动计算总评</span>
        <span class="preview-value num">{{ previewFinal ?? '—' }}</span>
        <span class="preview-level">{{ previewLevel || '三项齐全后计算' }}</span>
      </div>

      <div class="form-grid">
        <el-form-item label="查重率（%）">
          <el-input-number
            v-model="form.plagiarismRate"
            :min="0"
            :max="100"
            :precision="1"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="答辩时间">
          <el-date-picker
            v-model="form.defenseAt"
            type="datetime"
            value-format="YYYY-MM-DDTHH:mm:ss"
            placeholder="选择答辩时间"
          />
        </el-form-item>
      </div>
      <p v-if="formPlagiarismHint" class="plagiarism-hint" :class="formPlagiarismTone">
        {{ formPlagiarismHint }}
      </p>

      <div class="form-grid">
        <el-form-item label="答辩组">
          <el-input v-model="form.defenseGroup" maxlength="40" />
        </el-form-item>
        <el-form-item label="答辩地点">
          <el-input v-model="form.defenseLocation" maxlength="60" />
        </el-form-item>
      </div>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.form-grid.cols-3 {
  grid-template-columns: repeat(3, 1fr);
}

.preview {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin: 0 0 18px;
  padding: 12px 14px;
  background: var(--surface-soft);
  border: 1px solid var(--line-soft);
  border-radius: 4px;
}

.preview-label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--text-faint);
}

.preview-value {
  font-size: 24px;
  font-weight: 700;
  color: var(--jade-700);
}

.preview-level {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.plagiarism-hint {
  margin: -4px 0 14px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-faint);
}

.plagiarism-hint.warning {
  color: var(--amber-600);
}

.plagiarism-hint.danger {
  color: var(--clay-600);
}

@media (max-width: 900px) {
  .form-grid,
  .form-grid.cols-3 {
    grid-template-columns: 1fr;
  }
}
</style>
