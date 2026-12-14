import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeName, optionalText, validatePassword } from '../src/utils/validation.js'

test('姓名去除首尾空白并拒绝空值、非字符串、超长和控制字符', () => {
  assert.equal(normalizeName('  张三  '), '张三')
  for (const value of ['', '   ', null, 123, { name: '张三' }, '张\n三', '名'.repeat(31)]) {
    assert.throws(
      () => normalizeName(value),
      (error) => error.status === 400,
    )
  }
})

test('可选文本将空白归一化为 null，并拒绝对象、数组和超长内容', () => {
  assert.equal(optionalText('  ', { field: '院系', maxLength: 100 }), null)
  assert.equal(optionalText(null, { field: '院系', maxLength: 100 }), null)
  assert.equal(optionalText('软件学院', { field: '院系', maxLength: 100 }), '软件学院')
  for (const value of [123, {}, [], '院\n系', '长'.repeat(101)]) {
    assert.throws(
      () => optionalText(value, { field: '院系', maxLength: 100 }),
      (error) => error.status === 400,
    )
  }
})

test('密码至少 6 位且按 UTF-8 字节限制在 72 字节内', () => {
  assert.doesNotThrow(() => validatePassword('123456'))
  assert.doesNotThrow(() => validatePassword('密'.repeat(24)))
  for (const value of ['', '12345', null, undefined, 123456, {}, []]) {
    assert.throws(
      () => validatePassword(value),
      (error) => error.status === 400,
    )
  }
  // 25 个汉字为 75 字节，不能按“字符数 <=72”误放行
  assert.throws(() => validatePassword('密'.repeat(25)), /72 字节/)
})
