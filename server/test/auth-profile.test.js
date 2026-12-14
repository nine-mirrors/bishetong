// ── 个人中心资料接口测试：只允许修改本人白名单字段 ──
import test, { before, after, mock } from 'node:test'
import assert from 'node:assert/strict'

process.env.DATABASE_URL ||= 'mysql://test:test@localhost:3306/test'
process.env.JWT_SECRET ||= 'test-only-secret'

const users = new Map([
  [
    'u-student',
    {
      id: 'u-student',
      name: '学生甲',
      email: 'student@demo.edu',
      role: 'STUDENT',
      studentNo: '2023001',
      department: '计算机学院',
      isActive: true,
      tokenVersion: 0,
      createdAt: new Date('2026-01-01'),
    },
  ],
  [
    'u-advisor',
    {
      id: 'u-advisor',
      name: '导师乙',
      email: 'advisor@demo.edu',
      role: 'ADVISOR',
      studentNo: null,
      department: null,
      isActive: true,
      tokenVersion: 0,
      createdAt: new Date('2026-01-01'),
    },
  ],
])

mock.module('../src/lib/prisma.js', {
  namedExports: {
    prisma: {
      user: {
        findUnique: async ({ where }) => users.get(where.id) || null,
        update: async ({ where, data }) => {
          const user = users.get(where.id)
          Object.assign(user, data)
          return user
        },
      },
    },
  },
})

const { default: app } = await import('../src/app.js')
const { signToken } = await import('../src/utils/jwt.js')

let server
let baseUrl

before(async () => {
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  server.closeAllConnections?.()
  await new Promise((resolve) => server.close(resolve))
})

async function patchProfile(userId, body) {
  const response = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${signToken({ sub: userId, role: users.get(userId).role })}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const data = await response.json()
  return { response, data }
}

test('学生可以修改姓名、院系和学号，且响应不暴露密码哈希', async () => {
  const { response, data } = await patchProfile('u-student', {
    name: '  学生甲改  ',
    department: '  软件学院  ',
    studentNo: ' 2023999 ',
  })

  assert.equal(response.status, 200)
  assert.equal(data.name, '学生甲改')
  assert.equal(data.department, '软件学院')
  assert.equal(data.studentNo, '2023999')
  assert.equal(data.passwordHash, undefined)
})

test('邮箱、角色、isActive、tokenVersion 等额外字段不会被写入', async () => {
  const { response, data } = await patchProfile('u-student', {
    name: '正常姓名',
    email: 'attacker@example.com',
    role: 'ADMIN',
    isActive: false,
    tokenVersion: 99,
  })

  assert.equal(response.status, 200)
  assert.equal(data.email, 'student@demo.edu')
  assert.equal(data.role, 'STUDENT')
  assert.equal(data.isActive, true)
  assert.equal(users.get('u-student').tokenVersion, 0)
})

test('导师不能修改学号；姓名为空或超长时返回 400', async () => {
  const forbidden = await patchProfile('u-advisor', { studentNo: '2023001' })
  const emptyName = await patchProfile('u-advisor', { name: '   ' })
  const longName = await patchProfile('u-advisor', { name: '长'.repeat(31) })

  assert.equal(forbidden.response.status, 400)
  assert.match(forbidden.data.message, /仅学生/)
  assert.equal(emptyName.response.status, 400)
  assert.match(emptyName.data.message, /姓名不能为空/)
  assert.equal(longName.response.status, 400)
  assert.match(longName.data.message, /30/)
})

test('空白院系和学号归一化为 null，未知字段单独提交返回 400', async () => {
  const cleared = await patchProfile('u-student', { department: '   ', studentNo: '' })
  const unknown = await patchProfile('u-student', { role: 'ADMIN' })

  assert.equal(cleared.response.status, 200)
  assert.equal(cleared.data.department, null)
  assert.equal(cleared.data.studentNo, null)
  assert.equal(unknown.response.status, 400)
})
