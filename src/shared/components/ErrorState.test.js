import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ErrorState from './ErrorState.vue'

const buttonStub = {
  template: '<button type="button"><slot /></button>',
}

describe('ErrorState', () => {
  it('渲染标题、描述与重试按钮', () => {
    const wrapper = mount(ErrorState, {
      props: { description: '网络连接超时' },
      global: { stubs: { 'el-button': buttonStub } },
    })

    expect(wrapper.get('[role="alert"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('加载失败')
    expect(wrapper.text()).toContain('网络连接超时')
    expect(wrapper.get('button').text()).toContain('重新加载')
  })

  it('点击重试触发 retry 事件', async () => {
    const wrapper = mount(ErrorState, {
      props: { title: '数据加载失败', retryText: '重新加载' },
      global: { stubs: { 'el-button': buttonStub } },
    })

    expect(wrapper.text()).toContain('数据加载失败')
    expect(wrapper.get('button').text()).toContain('重新加载')
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
})
