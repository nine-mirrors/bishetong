import { expect, test } from '@playwright/test'

async function login(page, email) {
  await page.goto('/login')
  await page.locator('.login-form input').nth(0).fill(email)
  await page.locator('.login-form input').nth(1).fill('123456')
  // 等待登录接口真正返回，避免动画或网络抖动导致只看 URL 时误判
  const [response] = await Promise.all([
    page.waitForResponse(
      (resp) => resp.url().includes('/api/auth/login') && resp.request().method() === 'POST',
    ),
    page.locator('.login-form .submit').click(),
  ])
  expect(response.ok(), `登录失败：HTTP ${response.status()}`).toBeTruthy()
  // 首次冷启动时 Firefox 的路由跳转可能略慢，放宽等待避免误判
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 })
}

async function firstProjectId(page) {
  const token = await page.evaluate(() => localStorage.getItem('bishe_token'))
  const response = await page.request.get('/api/projects?page=1&pageSize=10', {
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(response.ok()).toBeTruthy()
  const data = await response.json()
  expect(data.list.length).toBeGreaterThan(0)
  return data.list[0].id
}

test.describe('学生：复杂项目详情', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, 'student@demo.edu')
  })

  test('六个标签、指导记录、签章、动态与文档下载可用', async ({ page }) => {
    const projectId = await firstProjectId(page)
    await page.goto(`/projects/${projectId}`)

    await expect(page.locator('button.tab')).toHaveCount(6)
    await expect(page.locator('body')).toContainText('里程碑')

    await page.getByRole('tab', { name: '指导记录', exact: true }).click()
    await expect(page.locator('body')).toContainText('导师反馈')

    await page.getByRole('tab', { name: '签章归档', exact: true }).click()
    await expect(page.locator('body')).toContainText('电子签章')

    await page.getByRole('tab', { name: '项目动态', exact: true }).click()
    await expect(page.locator('.activity-panel')).toBeVisible()

    await page.getByRole('tab', { name: '过程管理', exact: true }).click()
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: /下载/ }).first().click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.md$/)
  })

  test('学生访问教务看板进入 403 页', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/error\?code=403/)
    await expect(page.locator('body')).toContainText('没有访问权限')
  })
})

test.describe('学生：个人中心与 AI 助教', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, 'student@demo.edu')
  })

  test('个人资料只读边界正确，AI 回答按 SSE 事件渲染', async ({ page }) => {
    await page.goto('/profile')
    await expect(page.getByRole('heading', { name: '个人中心', exact: true })).toBeVisible()
    const email = page.locator('.profile-form input').nth(3)
    const role = page.locator('.profile-form input').nth(4)
    await expect(email).toBeDisabled()
    await expect(role).toBeDisabled()
    await expect(email).toHaveValue('student@demo.edu')

    await page.route('**/api/ai/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ enabled: true, defaultProvider: 'qwen', providers: [] }),
      })
    })

    let requestBody = null
    await page.route('**/api/ai/chat/stream', async (route) => {
      requestBody = route.request().postDataJSON()
      const frame = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
      const body = [
        frame('ready', {}),
        frame('delta', { content: '成绩发布后，' }),
        frame('delta', { content: '完成三方签名即可归档。' }),
        frame('done', { provider: 'qwen', model: 'qwen-plus' }),
      ].join('')
      await route.fulfill({ status: 200, contentType: 'text/event-stream; charset=utf-8', body })
    })

    await page.locator('.ai-fab').click()
    await page.getByRole('textbox', { name: '输入问题' }).fill('归档需要什么条件')
    await page.locator('.send-btn').click()

    const lastAnswer = page.locator('.copilot-body .msg.assistant .bubble-text').last()
    await expect(lastAnswer).toContainText('成绩发布后，完成三方签名即可归档。')
    await expect(page.locator('.send-btn:not(.stop-btn)')).toBeVisible()
    expect(requestBody.messages.some((item) => item.content === '归档需要什么条件')).toBeTruthy()
  })
})

test.describe('教务：管理页面数据', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, 'admin@demo.edu')
  })

  test('看板、申请、项目、用户、日志均有数据', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.locator('body')).toContainText('项目总数')

    for (const path of ['/applications', '/projects', '/admin/users', '/admin/logs']) {
      await page.goto(path)
      await expect(page.locator('table tbody tr').first()).toBeVisible()
      expect(await page.locator('table tbody tr').count()).toBeGreaterThan(0)
    }
  })
})
