// ── 请求字段通用校验：所有规则在写库前执行，避免 Prisma 原生异常变成 500 ──
import { HttpError } from './httpError.js'

export const PASSWORD_MAX_BYTES = 72
export const NAME_MAX_LENGTH = 30
export const DEPARTMENT_MAX_LENGTH = 100
export const STUDENT_NO_MAX_LENGTH = 30

const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/

/** bcrypt 只使用前 72 字节，超长密码直接拒绝，避免两个不同密码被静默截断为同一个 */
export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 6) {
    throw new HttpError(400, '密码至少 6 位且必须为字符串')
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new HttpError(400, `密码不能超过 ${PASSWORD_MAX_BYTES} 字节`)
  }
}

export function normalizeName(value) {
  if (typeof value !== 'string') throw new HttpError(400, '姓名格式不正确')
  const name = value.trim()
  if (!name) throw new HttpError(400, '姓名不能为空')
  if (name.length > NAME_MAX_LENGTH) {
    throw new HttpError(400, `姓名不能超过 ${NAME_MAX_LENGTH} 个字符`)
  }
  if (CONTROL_CHAR_PATTERN.test(name)) throw new HttpError(400, '姓名不能包含换行或控制字符')
  return name
}

/** 可选文本：null / undefined / 空白统一为 null；拒绝非字符串与控制字符 */
export function optionalText(value, { field, maxLength }) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string') throw new HttpError(400, `${field}格式不正确`)
  const text = value.trim()
  if (text.length > maxLength) throw new HttpError(400, `${field}不能超过 ${maxLength} 个字符`)
  if (CONTROL_CHAR_PATTERN.test(text)) throw new HttpError(400, `${field}不能包含换行或控制字符`)
  return text || null
}
