// ── 存档面板页面级测试：归档按钮必须与后端三方签名口径一致 ──
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import ArchivePanel from './ArchivePanel.vue'

const api = vi.hoisted(() => ({
  fetchSignatures: vi.fn(),
  fetchArchive: vi.fn(),
  fetchGrade: vi.fn(),
  archiveProject: vi.fn(),
  downloadArchive: vi.fn(),
  downloadTimestamp: vi.fn(),
  signProject: vi.fn(),
  verifyArchive: vi.fn(),
}))

vi.mock('@/shared/api/project.js', () => api)

vi.mock('@/stores/auth.js', async () => {
  const { computed } = await import('vue')
  const user = { id: 'u-admin', name: '教务', role: 'ADMIN' }
  return {
    useAuthStore: () => ({
      user,
      role: 'ADMIN',
      isAdmin: computed(() => true),
      isStudent: computed(() => false),
      canManage: computed(() => true),
    }),
  }
})

function signature(role) {
  return {
    id: `s-${role}`,
    userId: `u-${role}`,
    role,
    imageData: 'data:image/png;base64,AAAA',
    signedAt: new Date().toISOString(),
    user: { id: `u-${role}`, name: role, role },
  }
}

async function mountPanel({ signatures, grade }) {
  api.fetchSignatures.mockResolvedValue(signatures)
  api.fetchArchive.mockResolvedValue(null)
  api.fetchGrade.mockResolvedValue(grade)
  const wrapper = mount(ArchivePanel, {
    props: { projectId: 'p1', isAdmin: true },
    global: { plugins: [ElementPlus] },
  })
  await flushPromises()
  return wrapper
}

function archiveButton(wrapper) {
  return wrapper.findAll('button').find((button) => button.text().includes('归档并生成归档件'))
}

describe('ArchivePanel 归档按钮', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('只有学生与导师签名时按钮禁用（与后端三方要求一致）', async () => {
    const wrapper = await mountPanel({
      signatures: [signature('STUDENT'), signature('ADVISOR')],
      grade: { status: 'PUBLISHED' },
    })
    expect(archiveButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('学生、导师、教务三方签名齐全且成绩已发布时按钮可用', async () => {
    const wrapper = await mountPanel({
      signatures: [signature('STUDENT'), signature('ADVISOR'), signature('ADMIN')],
      grade: { status: 'PUBLISHED' },
    })
    expect(archiveButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('成绩未发布时即使三方签名齐全也禁用', async () => {
    const wrapper = await mountPanel({
      signatures: [signature('STUDENT'), signature('ADVISOR'), signature('ADMIN')],
      grade: { status: 'DRAFT' },
    })
    expect(archiveButton(wrapper).attributes('disabled')).toBeDefined()
  })
})
