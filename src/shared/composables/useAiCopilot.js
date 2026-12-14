// ── AI 助教会话状态：流式请求、停止、缓存与本地兜底 ──
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { aiChatStream, fetchAiStatus } from '@/shared/api/ai.js'
import { useAuthStore } from '@/stores/auth.js'
import { titleFor } from '@/app/pageTitles.js'
import { buildChatHistory } from '@/shared/utils/chatHistory.js'

const STORAGE_KEY = 'bishe_ai_chat'

const HELP_RULES = [
  {
    keys: ['盲审', '抽检'],
    content:
      '盲审抽检：成绩发布后，教务从“已发布且未抽检”的项目中随机抽取 1—20 篇，生成匿名编号 BR-年份-序号，并自动分配给非本人导师。评阅教师只能看到项目标题和材料，看不到学生与导师信息；提交评分与意见后，教务可查看总量、待评阅和平均分。',
  },
  {
    keys: ['优秀论文', '评优', '评选'],
    content:
      '优秀论文评选条件：成绩已发布、总评 ≥85、查重率 ≤30%、合规分 ≥80。教务在「论文评选」中授予校级或院级，学生与导师会收到通知；撤销后候选资格恢复。',
  },
  {
    keys: ['归档', '签章', '签名'],
    content:
      '归档流程：学生、导师与教务先完成手写签名，成绩发布后由教务执行归档。系统会生成 HTML 归档件并写入 SHA-256 摘要，项目锁定为“已归档”；在「签章归档」页可以校验归档内容是否被改动。',
  },
  {
    keys: ['查重', '重复率'],
    content:
      '系统已预留查重率字段，并纳入合规检查（≤30%）和优秀论文评选。真实查重需要接入学校机构账号的检测 API（如万方、维普、大雅）；结果回写后会自动参与规则计算。',
  },
  {
    keys: ['合规', '检查项'],
    content:
      '合规检查共 100 分：任务书已确认 20、指导记录 ≥6 次 20、开题通过 20、中期通过 20、论文/设计说明书 15、查重率 ≤30% 5。低于 80 分不建议进入归档。',
  },
  {
    keys: ['风险', '预警'],
    content:
      '进度风险由四个因子加权：里程碑逾期 35%、整体完成度 25%、临近截止 20%、批阅等待 20%。分数 0—100，≥60 高风险、≥30 中风险，并会给出可执行的改进建议。',
  },
  {
    keys: ['指导记录', '反馈'],
    content:
      '学生每周提交一次指导记录，导师逐条回复。指导记录会进入合规评分（≥6 次得满分），也是归档材料的一部分。导师可在回复弹窗中使用“AI 生成反馈草稿”再人工修改。',
  },
  {
    keys: ['阶段', '流程', '下一步'],
    content:
      '全流程：选题申请 → 导师审核立项 → 任务书下达与确认 → 每周指导记录 → 开题/中期里程碑 → 合规检查 → 评阅与答辩成绩 → 教务发布 → 学生/导师签名 → 教务归档 → 优秀论文评选。阶段只能逐级推进。',
  },
]

function localAnswer(question) {
  const hit = HELP_RULES.find((rule) => rule.keys.some((key) => question.includes(key)))
  if (hit) return { content: hit.content, matched: true }
  return {
    content:
      '当前未配置 AI Key，只能回答内置规则。你可以问我：盲审抽检、优秀论文、归档签章、合规检查、进度风险、指导记录或整体流程。配置 QWEN_API_KEY 或 DEEPSEEK_API_KEY 后即可自由对话。',
    matched: false,
  }
}

export function useAiCopilot() {
  const auth = useAuthStore()
  const route = useRoute()

  const visible = ref(false)
  const typing = ref(false)
  const draft = ref('')
  const bodyRef = ref(null)
  const status = ref({ enabled: false, defaultProvider: null })
  const messages = ref([])
  // 每次发送使用独立会话，停止后立即重发时，旧请求的 finally 不会误改新消息
  let activeSession = null

  const welcome = computed(() => {
    const base =
      '你好，我是毕设通助教。可以问我流程与规则，也可以让我帮你起草指导反馈、评语或合规建议。'
    return status.value.enabled
      ? base
      : `${base}\n当前未配置 AI Key，我会用内置规则回答；配置后可进行自由对话。`
  })

  const quickPrompts = computed(() => {
    if (auth.isAdmin) {
      return ['盲审抽检怎么抽', '优秀论文评选条件', '归档需要哪些条件']
    }
    if (auth.isAdvisor) {
      return ['怎么写好指导反馈', '盲审评阅要注意什么', '优秀论文评选条件']
    }
    return ['毕业设计各阶段要做什么', '合规检查看哪些项', '归档流程是什么']
  })

  function restore() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]')
      if (Array.isArray(cached) && cached.length) {
        messages.value = cached
          .slice(-30)
          .filter((item) => item && (item.role === 'user' || item.role === 'assistant'))
          .map((item) => ({
            ...item,
            // 刷新或异常退出后，旧的“生成中”状态不能被还原成永久加载
            streaming: false,
            stopped: false,
            errorMessage: String(item.errorMessage || ''),
            // 没有正文的空占位直接丢弃，避免刷新后出现空白 AI 气泡
            content: String(item.content || ''),
          }))
          .filter((item) => item.content || item.errorMessage)
        return messages.value.length > 0
      }
    } catch {
      // 忽略损坏的缓存
    }
    return false
  }

  function persist() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.value.slice(-30)))
    } catch {
      // 存储不可用时忽略
    }
  }

  function scrollToBottom() {
    nextTick(() => {
      if (bodyRef.value) bodyRef.value.scrollTop = bodyRef.value.scrollHeight
    })
  }

  function push(message) {
    const item = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      content: '',
      source: '',
      streaming: false,
      stopped: false,
      errorMessage: '',
      ...message,
    }
    messages.value.push(item)
    persist()
    scrollToBottom()
    // 必须返回数组中的响应式代理；直接返回原始 item 时，流式追加不会触发视图更新
    return messages.value[messages.value.length - 1]
  }

  function resetWelcome() {
    messages.value = [
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        content: welcome.value,
        source: status.value.enabled ? 'AI' : 'LOCAL',
      },
    ]
    persist()
  }

  async function loadStatus() {
    try {
      status.value = await fetchAiStatus()
    } catch {
      status.value = { enabled: false, defaultProvider: null }
    }
  }

  onMounted(async () => {
    await loadStatus()
    if (!restore()) resetWelcome()
  })

  async function openCopilot() {
    visible.value = true
    if (!messages.value.length) resetWelcome()
    scrollToBottom()
    loadStatus()
  }

  async function clearChat() {
    if (messages.value.length <= 1) return
    try {
      await ElMessageBox.confirm('清空后本次会话记录将不再保留，确认清空？', '清空对话', {
        type: 'warning',
        confirmButtonText: '清空',
        cancelButtonText: '取消',
      })
    } catch {
      return
    }
    if (typing.value) stopGenerating()
    resetWelcome()
  }

  function flushSession(session) {
    if (session.frame) cancelAnimationFrame(session.frame)
    session.frame = 0
    if (session.pendingDelta) {
      session.message.content += session.pendingDelta
      session.pendingDelta = ''
      scrollToBottom()
    }
  }

  function stopGenerating() {
    activeSession?.controller.abort()
    // 立即恢复输入能力，网络读取的收尾由 send 的 finally 完成
    typing.value = false
  }

  watch(visible, (open) => {
    // 关闭抽屉后继续接收没有意义，还会占用模型请求；重新打开可重新提问
    if (!open && typing.value) stopGenerating()
  })

  watch(
    () => auth.token,
    (token) => {
      if (!token && typing.value) stopGenerating()
    },
  )

  onUnmounted(() => {
    activeSession?.controller.abort()
    if (activeSession) flushSession(activeSession)
  })

  async function send(preset) {
    const content = String(preset ?? draft.value).trim()
    if (!content || typing.value) return
    draft.value = ''
    push({ role: 'user', content })

    if (!status.value.enabled) {
      const local = localAnswer(content)
      push({ role: 'assistant', content: local.content, source: 'LOCAL' })
      return
    }

    typing.value = true
    const session = {
      controller: new AbortController(),
      message: push({ role: 'assistant', content: '', source: 'AI', streaming: true }),
      frame: 0,
      pendingDelta: '',
      provider: 'AI',
    }
    activeSession = session
    scrollToBottom()

    try {
      const history = buildChatHistory(messages.value, session.message.id)

      await aiChatStream(
        { messages: history, context: titleFor(route.name) },
        {
          signal: session.controller.signal,
          onDelta: (delta) => {
            session.pendingDelta += delta
            // 每一帧最多写入一次响应式状态，降低长回答的渲染开销
            if (!session.frame) {
              session.frame = requestAnimationFrame(() => flushSession(session))
            }
          },
          onDone: (meta) => {
            session.provider = String(meta.provider || 'AI').toUpperCase()
          },
        },
      )

      flushSession(session)
      session.message.source = session.provider
    } catch (error) {
      flushSession(session)
      const stopped = session.controller.signal.aborted || error.name === 'AbortError'
      const hasPartial = Boolean(session.message.content)

      if (stopped) {
        session.message.stopped = true
        session.message.source = 'SYSTEM'
      } else if (!hasPartial && (error.status === 503 || localAnswer(content).matched)) {
        // 未输出任何正文时才使用本地规则，避免把两种回答拼接在一起
        const local = localAnswer(content)
        session.message.content = local.content
        session.message.source = 'LOCAL'
      } else if (!hasPartial) {
        session.message.content = '暂时无法获得 AI 回答，请稍后重试。'
        session.message.errorMessage = error.message || 'AI 调用失败'
        session.message.source = 'SYSTEM'
      } else {
        session.message.errorMessage = `连接中断，以上为已生成内容（${error.message || '网络异常'}）`
        session.message.source = 'SYSTEM'
      }
    } finally {
      flushSession(session)
      session.message.streaming = false
      if (activeSession === session) {
        activeSession = null
        typing.value = false
      }
      persist()
      scrollToBottom()
    }
  }

  return {
    visible,
    typing,
    draft,
    bodyRef,
    status,
    messages,
    quickPrompts,
    openCopilot,
    clearChat,
    stopGenerating,
    send,
  }
}
