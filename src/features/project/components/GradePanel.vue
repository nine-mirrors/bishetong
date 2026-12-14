<script setup>
// ── 项目详情 · 合规检查与评阅成绩 ──
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  fetchCompliance,
  fetchGrade,
  publishGrade,
} from '@/shared/api/project.js'
import { aiAssist } from '@/shared/api/ai.js'
import { formatDateTime } from '@/shared/utils/format.js'
import { plagiarismTone } from '@rules/grading.js'
import AnimatedNumber from '@/shared/components/AnimatedNumber.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import ErrorState from '@/shared/components/ErrorState.vue'
import GradeEntryDialog from './GradeEntryDialog.vue'

const props = defineProps({
  projectId: { type: String, required: true },
  isStudent: { type: Boolean, default: false },
  canManage: { type: Boolean, default: false },
  isAdmin: { type: Boolean, default: false },
})

const loading = ref(false)
const grade = ref(null)
const compliance = ref(null)
const loadError = ref('')

async function loadData() {
  loading.value = true
  loadError.value = ''
  try {
    const [gradeData, complianceData] = await Promise.all([
      fetchGrade(props.projectId),
      fetchCompliance(props.projectId),
    ])
    grade.value = gradeData
    compliance.value = complianceData
  } catch (error) {
    loadError.value = error.message || '加载成绩与合规信息失败'
  } finally {
    loading.value = false
  }
}

onMounted(loadData)
watch(() => props.projectId, loadData)

const complianceTagType = computed(() => {
  if (!compliance.value) return 'info'
  return compliance.value.level === 'READY'
    ? 'success'
    : compliance.value.level === 'RISK'
      ? 'warning'
      : 'danger'
})

// ── 成绩编辑 ──
const editVisible = ref(false)
const publishing = ref(false)

function openEdit() {
  editVisible.value = true
}

async function handlePublish() {
  try {
    await ElMessageBox.confirm('发布后学生可见成绩，且不能再修改，确认发布？', '发布成绩', {
      type: 'warning',
    })
  } catch {
    return
  }
  publishing.value = true
  try {
    grade.value = await publishGrade(props.projectId)
    ElMessage.success('成绩已发布')
    loadData()
  } catch (error) {
    ElMessage.error(error.message)
  } finally {
    publishing.value = false
  }
}

const published = computed(() => grade.value?.status === 'PUBLISHED')

// ── 查重率阈值提示（阈值来自共享规则） ──
const plagiarismHint = computed(() => {
  const tone = plagiarismTone(grade.value?.plagiarismRate)
  if (tone === 'danger') return '查重率偏高，建议复核后再发布'
  if (tone === 'warning') return '查重率接近警戒线，请留意'
  return ''
})

// ── AI 合规建议 ──
const aiVisible = ref(false)
const aiLoading = ref(false)
const aiAdvice = ref('')

async function generateAdvice() {
  aiLoading.value = true
  aiVisible.value = true
  aiAdvice.value = ''
  try {
    const result = await aiAssist({ type: 'compliance_advice', projectId: props.projectId })
    aiAdvice.value = result.content
  } catch (error) {
    aiVisible.value = false
    ElMessage.error(error.message)
  } finally {
    aiLoading.value = false
  }
}
</script>

<template>
  <div v-loading="loading" class="grade-wrap">
    <div v-if="loadError && !loading" class="grade-error">
      <ErrorState title="成绩与合规信息加载失败" :description="loadError" @retry="loadData" />
    </div>
    <template v-else>
      <section v-if="compliance" class="panel">
        <div class="panel-head">
          <div class="panel-title">
            <h2 class="section-title">毕业设计合规检查</h2>
            <span class="panel-count num">{{ compliance.score }} / 100</span>
          </div>
          <div class="head-actions">
            <el-button v-if="canManage || isAdmin" size="small" @click="generateAdvice">AI 建议</el-button>
            <el-tag :type="complianceTagType" effect="light">{{ compliance.levelLabel }}</el-tag>
          </div>
        </div>

        <div class="compliance-body">
          <div class="compliance-bar">
            <span class="compliance-fill" :style="{ width: `${compliance.score}%` }" />
          </div>

          <ul class="checklist">
            <li v-for="factor in compliance.factors" :key="factor.key" class="check-item">
              <span class="check-dot" :class="{ passed: factor.passed }" />
              <div class="check-main">
                <div class="check-head">
                  <span class="check-label">{{ factor.label }}</span>
                  <span class="check-weight num">{{ factor.weight }} 分</span>
                </div>
                <p v-if="!factor.passed" class="check-advice">{{ factor.advice }}</p>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div class="panel-title">
            <h2 class="section-title">评阅与答辩成绩</h2>
            <el-tag v-if="grade" :type="published ? 'success' : 'info'" effect="light" size="small">
              {{ published ? '已发布' : '草稿' }}
            </el-tag>
          </div>
          <div class="head-actions">
            <el-button v-if="canManage && !published" type="primary" size="small" @click="openEdit">
              {{ grade ? '编辑成绩' : '录入成绩' }}
            </el-button>
            <el-button
              v-if="isAdmin && grade && !published"
              size="small"
              :loading="publishing"
              @click="handlePublish"
            >
              发布成绩
            </el-button>
          </div>
        </div>

        <div v-if="grade" class="grade-body">
          <div class="score-grid">
            <div class="score-item">
              <span class="score-label">导师评分</span>
              <strong class="num">{{ grade.advisorScore ?? '—' }}</strong>
              <span class="score-weight num">30%</span>
            </div>
            <div class="score-item">
              <span class="score-label">评阅评分</span>
              <strong class="num">{{ grade.reviewerScore ?? '—' }}</strong>
              <span class="score-weight num">30%</span>
            </div>
            <div class="score-item">
              <span class="score-label">答辩评分</span>
              <strong class="num">{{ grade.defenseScore ?? '—' }}</strong>
              <span class="score-weight num">40%</span>
            </div>
            <div class="score-item total">
              <span class="score-label">总评</span>
              <strong class="num">
                <AnimatedNumber v-if="grade.finalScore !== null" :value="grade.finalScore" :decimals="1" />
                <template v-else>—</template>
              </strong>
              <span class="score-weight">{{ grade.level || '待计算' }}</span>
            </div>
          </div>

          <dl class="grade-facts">
            <div>
              <dt>查重率</dt>
              <dd class="num" :class="plagiarismTone(grade.plagiarismRate)">
                {{ grade.plagiarismRate ?? '—' }}%
              </dd>
            </div>
            <div><dt>答辩组</dt><dd>{{ grade.defenseGroup || '—' }}</dd></div>
            <div><dt>答辩地点</dt><dd>{{ grade.defenseLocation || '—' }}</dd></div>
            <div><dt>答辩时间</dt><dd class="num">{{ grade.defenseAt ? formatDateTime(grade.defenseAt) : '—' }}</dd></div>
            <div v-if="published"><dt>发布时间</dt><dd class="num">{{ formatDateTime(grade.publishedAt) }}</dd></div>
          </dl>

          <p
            v-if="plagiarismHint"
            class="plagiarism-alert"
            :class="plagiarismTone(grade.plagiarismRate)"
            role="status"
          >
            <span class="alert-dot" aria-hidden="true" />{{ plagiarismHint }}
          </p>
        </div>

        <EmptyState
          v-else-if="!loading"
          :title="isStudent ? '成绩尚未发布' : '尚未录入成绩'"
          :description="isStudent ? '答辩与评阅完成后，教务会统一发布成绩。' : '录入导师评分、评阅评分与答辩评分后，系统自动计算总评。'"
          :action-text="canManage ? '录入成绩' : ''"
          @action="openEdit"
        />
      </section>
    </template>

    <el-dialog v-model="aiVisible" title="AI 合规改进建议" width="520px">
      <div v-loading="aiLoading" class="ai-advice">
        <p v-if="aiAdvice" class="ai-text">{{ aiAdvice }}</p>
        <p v-else-if="!aiLoading" class="ai-empty">暂无建议</p>
      </div>
      <template #footer>
        <el-button @click="aiVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <GradeEntryDialog
      v-model="editVisible"
      :project-id="projectId"
      :grade="grade"
      @saved="loadData"
    />
  </div>
</template>

<style scoped>
.grade-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.panel-count {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--text-faint);
}

.head-actions {
  display: flex;
  gap: 8px;
}

.ai-advice {
  min-height: 80px;
}

.ai-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.9;
  color: var(--text-primary);
  white-space: pre-line;
}

.ai-empty {
  margin: 0;
  font-size: 11px;
  color: var(--text-faint);
}

.compliance-body {
  padding: 18px 20px 20px;
}

.compliance-bar {
  height: 6px;
  border-radius: 3px;
  background: var(--line-soft);
  overflow: hidden;
}

.compliance-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: linear-gradient(90deg, var(--jade-500), var(--jade-300));
  transition: width 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}

.checklist {
  list-style: none;
  margin: 18px 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px 24px;
}

.check-item {
  display: flex;
  gap: 10px;
}

.check-dot {
  width: 8px;
  height: 8px;
  margin-top: 5px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--surface);
  flex-shrink: 0;
}

.check-dot.passed {
  border-color: var(--moss-600);
  background: var(--moss-600);
  box-shadow: 0 0 0 3px rgba(31, 122, 77, 0.12);
}

.check-main {
  flex: 1;
  min-width: 0;
}

.check-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.check-label {
  font-size: 12.5px;
  color: var(--text-primary);
}

.check-weight {
  font-size: 9.5px;
  color: var(--text-faint);
}

.check-advice {
  margin: 4px 0 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.grade-body {
  padding: 18px 20px 20px;
}

.score-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1px;
  background: var(--line-soft);
  border: 1px solid var(--line-soft);
}

.score-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  background: var(--surface);
}

.score-item.total {
  background: var(--surface-soft);
}

.score-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.score-item strong {
  font-size: 26px;
  font-weight: 700;
  line-height: 1;
}

.score-item.total strong {
  color: var(--jade-700);
}

.score-weight {
  font-size: 9.5px;
  color: var(--text-faint);
}

.grade-facts {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0 24px;
  margin: 18px 0 0;
  padding: 0;
}

.grade-facts div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px dashed var(--line-soft);
  font-size: 11.5px;
}

.grade-facts dt {
  color: var(--text-secondary);
}

.grade-facts dd {
  margin: 0;
  text-align: right;
  color: var(--text-primary);
}

.plagiarism-alert {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 14px 0 0;
  padding: 9px 12px;
  border: 1px solid var(--line);
  border-radius: var(--border-radius-base);
  background: var(--surface-soft);
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.plagiarism-alert.warning {
  border-color: rgba(217, 152, 38, 0.4);
  background: rgba(217, 152, 38, 0.08);
  color: var(--amber-600);
}

.plagiarism-alert.danger {
  border-color: rgba(176, 74, 49, 0.4);
  background: rgba(176, 74, 49, 0.08);
  color: var(--clay-600);
}

.alert-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}

.grade-facts dd.warning {
  color: var(--amber-600);
}

.grade-facts dd.danger {
  color: var(--clay-600);
  font-weight: 600;
}

@media (max-width: 900px) {
  .checklist {
    grid-template-columns: 1fr;
  }

  .score-grid {
    grid-template-columns: 1fr 1fr;
  }

  .grade-facts {
    grid-template-columns: 1fr;
  }
}
</style>
