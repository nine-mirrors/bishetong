// ── AI 对话历史整理 ──

/**
 * 只把真实、完整的用户/AI 消息发给模型。
 * 排除当前空助手占位、本地兜底、系统错误和停止提示，避免污染上下文。
 * @param {Array} messages 当前界面消息
 * @param {string} currentAssistantId 本轮助手占位 ID
 * @param {number} limit 最多保留最近条数
 */
export function buildChatHistory(messages, currentAssistantId, limit = 8) {
  return messages
    .filter(
      (item) =>
        item.id !== currentAssistantId &&
        (item.role === 'user' ||
          (item.role === 'assistant' &&
            !['LOCAL', 'SYSTEM'].includes(item.source) &&
            !item.errorMessage)) &&
        item.content,
    )
    .slice(-limit)
    .map((item) => ({ role: item.role, content: item.content }))
}
