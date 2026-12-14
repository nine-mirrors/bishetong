// ── 数据库迁移启动脚本 ──
// 新库：直接执行 migrate deploy，创建基线表结构
// 存量库（曾用 db push 建表）：先补记基线迁移，再执行增量迁移，避免 P3005 启动失败
import { execFileSync } from 'node:child_process'
import { PrismaClient } from '@prisma/client'

const BASELINE = '20261214000000_init'
const prisma = new PrismaClient()

function prismaCli(args) {
  execFileSync('npx', ['prisma', ...args], { stdio: 'inherit', env: process.env })
}

async function tableExists(name) {
  const rows = await prisma.$queryRaw`
    SELECT COUNT(*) AS count
    FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = ${name}
  `
  return Number(rows[0]?.count) > 0
}

async function main() {
  const hasMigrations = await tableExists('_prisma_migrations')
  const hasExistingSchema = await tableExists('users')

  if (!hasMigrations && hasExistingSchema) {
    console.log(`[db] 检测到 db push 创建的存量库，补记基线迁移 ${BASELINE}`)
    prismaCli(['migrate', 'resolve', '--applied', BASELINE])
  }

  prismaCli(['migrate', 'deploy'])
}

try {
  await main()
} catch (error) {
  console.error('[db] 数据库迁移失败：', error.message)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
