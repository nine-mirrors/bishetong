import { describe, expect, it } from 'vitest'
import { buildChatHistory } from './chatHistory.js'

function message(id, role, content, extra = {}) {
  return { id, role, content, ...extra }
}

describe('buildChatHistory', () => {
  it('保留本轮用户问题并排除当前空助手占位', () => {
    const history = buildChatHistory(
      [message('u1', 'user', '盲审规则'), message('a1', 'assistant', '', { streaming: true })],
      'a1',
    )
    expect(history).toEqual([{ role: 'user', content: '盲审规则' }])
  })

  it('排除本地兜底、系统错误、空内容和已停止消息', () => {
    const history = buildChatHistory(
      [
        message('u1', 'user', '问题一'),
        message('local', 'assistant', '内置规则', { source: 'LOCAL' }),
        message('u2', 'user', '问题二'),
        message('error', 'assistant', '部分回答', { source: 'SYSTEM', errorMessage: '连接中断' }),
        message('empty', 'assistant', ''),
        message('ok', 'assistant', '完整回答', { source: 'QWEN' }),
      ],
      'current',
    )

    expect(history).toEqual([
      { role: 'user', content: '问题一' },
      { role: 'user', content: '问题二' },
      { role: 'assistant', content: '完整回答' },
    ])
  })

  it('只保留最近 8 条并转换为接口角色结构', () => {
    const rows = Array.from({ length: 12 }, (_, index) =>
      message(`m${index}`, index % 2 ? 'assistant' : 'user', `内容${index}`, {
        source: index % 2 ? 'QWEN' : '',
      }),
    )
    const history = buildChatHistory(rows, 'not-exist')

    expect(history).toHaveLength(8)
    expect(history[0].content).toBe('内容4')
    expect(history.at(-1).content).toBe('内容11')
    expect(history.every((item) => item.id === undefined && item.content)).toBe(true)
  })
})
