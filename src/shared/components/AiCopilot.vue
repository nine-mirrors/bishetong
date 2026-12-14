<template>
  <div>
    <button
      type="button"
      class="ai-fab"
      :class="{ open: visible }"
      aria-label="AI 助教"
      aria-haspopup="dialog"
      :aria-expanded="visible"
      @click="openCopilot"
    >
      <span class="fab-ring" aria-hidden="true" />
      <el-icon class="fab-icon"><ChatDotRound /></el-icon>
      <span class="fab-label">AI 助教</span>
      <span class="fab-status" :class="{ on: status.enabled }" />
    </button>

    <el-drawer
      v-model="visible"
      direction="rtl"
      size="420px"
      :with-header="false"
      append-to-body
      class="ai-drawer"
    >
      <div class="copilot">
        <header class="copilot-head">
          <div class="head-brand">
            <span class="head-mark">AI</span>
            <div class="head-copy">
              <strong>毕设通助教</strong>
              <span class="head-sub num">{{ status.enabled ? 'AI ONLINE' : 'LOCAL HELP' }}</span>
            </div>
          </div>
          <div class="head-actions">
            <button type="button" class="ghost-btn" @click="clearChat">清空</button>
            <button type="button" class="ghost-btn" @click="visible = false">关闭</button>
          </div>
        </header>

        <div
          ref="bodyRef"
          class="copilot-body"
          role="log"
          :aria-live="typing ? 'off' : 'polite'"
          aria-label="对话记录"
        >
          <div v-for="item in messages" :key="item.id" class="msg" :class="item.role">
            <span v-if="item.role === 'assistant'" class="msg-avatar">AI</span>
            <div class="bubble">
              <div v-if="item.streaming && !item.content" class="typing" aria-label="AI 正在思考">
                <span /><span /><span />
              </div>
              <template v-else>
                <p class="bubble-text">
                  {{ item.content }}<span v-if="item.streaming" class="stream-caret" aria-hidden="true" />
                </p>
                <p v-if="item.errorMessage" class="bubble-error">{{ item.errorMessage }}</p>
                <p v-if="item.stopped" class="bubble-error">已停止生成</p>
              </template>
              <span v-if="item.source" class="bubble-source num">{{ item.source }}</span>
            </div>
          </div>
        </div>

        <div class="quick-row">
          <button
            v-for="prompt in quickPrompts"
            :key="prompt"
            type="button"
            class="quick-chip"
            @click="send(prompt)"
          >
            {{ prompt }}
          </button>
        </div>

        <footer class="copilot-foot">
          <textarea
            v-model="draft"
            class="chat-input"
            rows="2"
            maxlength="500"
            aria-label="输入问题"
            placeholder="问我流程、规则，或让我帮你起草内容…"
            @keydown.enter.exact.prevent="send()"
          />
          <button
            v-if="typing"
            type="button"
            class="send-btn stop-btn"
            @click="stopGenerating"
          >
            停止
          </button>
          <button
            v-else
            type="button"
            class="send-btn"
            :disabled="!draft.trim()"
            @click="send()"
          >
            发送
          </button>
        </footer>
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
// ── AI 悬浮球 + 抽屉式对话（视图层；会话逻辑见 useAiCopilot） ──
import { ChatDotRound } from '@element-plus/icons-vue'
import { useAiCopilot } from '@/shared/composables/useAiCopilot.js'

const {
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
} = useAiCopilot()
</script>

<style scoped>
.ai-fab {
  position: fixed;
  right: 24px;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  z-index: 1800;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  width: 56px;
  height: 56px;
  padding: 0;
  border: 1px solid rgba(123, 211, 182, 0.35);
  border-radius: 999px;
  background: linear-gradient(150deg, #10201b, #0b1512 70%);
  color: var(--jade-200);
  cursor: pointer;
  box-shadow: 0 14px 34px rgba(11, 21, 18, 0.32);
  transition:
    width 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.2s ease;
}

@media (hover: hover) and (pointer: fine) {
  .ai-fab:hover {
    width: 138px;
    justify-content: flex-start;
    padding-left: 16px;
    gap: 10px;
    transform: translateY(-2px);
  }
}

.fab-ring {
  position: absolute;
  inset: -6px;
  border-radius: 999px;
  border: 1px solid rgba(123, 211, 182, 0.28);
  animation: fab-pulse 2.8s ease-out infinite;
  pointer-events: none;
}

.fab-icon {
  font-size: 22px;
  color: var(--jade-200);
  flex-shrink: 0;
}

.fab-label {
  max-width: 0;
  opacity: 0;
  overflow: hidden;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  transition:
    max-width 0.28s ease,
    opacity 0.2s ease;
}

@media (hover: hover) and (pointer: fine) {
  .ai-fab:hover .fab-label {
    max-width: 86px;
    opacity: 1;
  }
}

.fab-status {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid var(--ink-900);
  background: var(--amber-500, #d99a2b);
}

.fab-status.on {
  background: var(--jade-300);
}

@keyframes fab-pulse {
  0% {
    transform: scale(0.9);
    opacity: 0.7;
  }

  70% {
    transform: scale(1.18);
    opacity: 0;
  }

  100% {
    opacity: 0;
  }
}

.copilot {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--paper);
}

.copilot-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px;
  background:
    radial-gradient(circle at 88% -20%, rgba(123, 211, 182, 0.22), transparent 60%), var(--ink-900);
  color: #e8efeb;
}

.head-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.head-mark {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(123, 211, 182, 0.45);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--jade-200);
}

.head-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.head-copy strong {
  font-size: 14px;
  letter-spacing: 0.04em;
}

.head-sub {
  font-size: 8.5px;
  letter-spacing: 0.2em;
  color: rgba(232, 239, 235, 0.45);
}

.head-actions {
  display: flex;
  gap: 6px;
}

.ghost-btn {
  padding: 5px 8px;
  border: 1px solid rgba(232, 239, 235, 0.16);
  border-radius: 3px;
  background: transparent;
  font-size: 10.5px;
  color: rgba(232, 239, 235, 0.7);
  cursor: pointer;
  transition:
    border-color 0.16s ease,
    color 0.16s ease;
}

.ghost-btn:hover {
  border-color: rgba(123, 211, 182, 0.5);
  color: #fff;
}

.copilot-body {
  flex: 1;
  overflow-y: auto;
  padding: 18px 16px 8px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background-image: radial-gradient(circle at 1px 1px, rgba(11, 21, 18, 0.045) 1px, transparent 0);
  background-size: 22px 22px;
}

.msg {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  max-width: 100%;
}

.msg.user {
  justify-content: flex-end;
}

.msg-avatar {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  border-radius: 3px;
  border: 1px solid var(--jade-300);
  background: var(--surface);
  font-family: var(--font-mono);
  font-size: 8px;
  color: var(--jade-700);
}

.bubble {
  max-width: 300px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 2px 10px 10px 10px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}

.msg.user .bubble {
  border-color: transparent;
  border-radius: 10px 2px 10px 10px;
  background: var(--ink-900);
  color: #e8efeb;
  box-shadow: 0 10px 22px rgba(11, 21, 18, 0.18);
}

.bubble-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.8;
  white-space: pre-line;
}

.stream-caret {
  display: inline-block;
  width: 6px;
  height: 13px;
  margin-left: 2px;
  vertical-align: -2px;
  background: var(--jade-600);
  animation: caret-blink 0.9s steps(2, start) infinite;
}

@keyframes caret-blink {
  to {
    visibility: hidden;
  }
}

.bubble-error {
  margin: 7px 0 0;
  padding-top: 7px;
  border-top: 1px dashed var(--line);
  font-size: 10.5px;
  line-height: 1.6;
  color: var(--clay-600);
}

.stop-btn {
  border-color: var(--line);
  background: var(--surface-soft);
  color: var(--text-regular);
}

.stop-btn:hover {
  border-color: var(--clay-600);
  background: var(--clay-100);
  color: var(--clay-600);
}

.bubble-source {
  display: block;
  margin-top: 6px;
  font-size: 8px;
  letter-spacing: 0.14em;
  color: var(--text-faint);
}

.msg.user .bubble-source {
  color: rgba(232, 239, 235, 0.4);
}

.typing {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 14px 14px;
}

.typing span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--jade-500);
  animation: typing-bounce 1.1s ease-in-out infinite;
}

.typing span:nth-child(2) {
  animation-delay: 0.15s;
}

.typing span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes typing-bounce {
  0%,
  60%,
  100% {
    transform: translateY(0);
    opacity: 0.35;
  }

  30% {
    transform: translateY(-4px);
    opacity: 1;
  }
}

.quick-row {
  display: flex;
  gap: 8px;
  padding: 10px 16px;
  overflow-x: auto;
  border-top: 1px solid var(--line-soft);
  background: var(--paper);
}

.quick-chip {
  flex-shrink: 0;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  font-size: 10.5px;
  color: var(--text-secondary);
  cursor: pointer;
  transition:
    border-color 0.16s ease,
    color 0.16s ease,
    background 0.16s ease;
}

.quick-chip:hover {
  border-color: var(--jade-300);
  background: var(--jade-100);
  color: var(--jade-700);
}

.copilot-foot {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 12px 16px 16px;
  border-top: 1px solid var(--line);
  background: var(--surface);
}

.chat-input {
  flex: 1;
  resize: none;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--surface-soft);
  font-family: var(--font-sans);
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-primary);
  outline: none;
  transition: border-color 0.16s ease;
}

.chat-input:focus {
  border-color: var(--jade-300);
}

.send-btn {
  height: 38px;
  padding: 0 16px;
  border: 1px solid var(--ink-900);
  border-radius: 4px;
  background: var(--ink-900);
  font-size: 12px;
  color: #e8efeb;
  cursor: pointer;
  transition:
    background 0.16s ease,
    border-color 0.16s ease;
}

.send-btn:hover:not(:disabled) {
  background: var(--jade-700);
  border-color: var(--jade-700);
}

.send-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

@media (max-width: 600px) {
  .ai-fab {
    right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
    width: 48px;
    height: 48px;
  }

  .fab-icon {
    font-size: 20px;
  }

  .fab-status {
    top: 6px;
    right: 6px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fab-ring {
    animation: none;
  }

  .typing span,
  .stream-caret {
    animation: none;
  }
}
</style>

<style>
.ai-drawer .el-drawer__body {
  padding: 0;
  overflow: hidden;
}

.ai-drawer.el-drawer {
  max-width: 100%;
}
</style>
