// ── 密码哈希 ──
import bcrypt from 'bcryptjs'

const SALT_ROUNDS = 10

export function normalizePasswordInput(value) {
  // bcrypt 只接受字符串；对象/数组/数字直接传入会抛原生异常并变成 500
  return typeof value === 'string' ? value : null
}

export function hashPassword(plain) {
  const password = normalizePasswordInput(plain)
  if (password === null) return Promise.reject(new TypeError('密码必须是字符串'))
  return bcrypt.hash(password, SALT_ROUNDS)
}

export function comparePassword(plain, hash) {
  const password = normalizePasswordInput(plain)
  if (password === null) return Promise.resolve(false)
  return bcrypt.compare(password, hash)
}
