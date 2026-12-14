import test from 'node:test'
import assert from 'node:assert/strict'
import { getOptionalPagination, getPagination } from '../src/utils/pagination.js'

test('普通分页参数转为整数并限制 pageSize 不超过 100', () => {
  assert.deepEqual(getPagination({ page: '2', pageSize: '20' }), {
    page: 2,
    pageSize: 20,
    skip: 20,
    take: 20,
  })
  assert.equal(getPagination({ pageSize: '1000' }).pageSize, 100)
})

test('小数、负数、NaN、无穷大和数组参数不会产生非法 skip', () => {
  for (const page of ['1.5', '-3', 'abc', 'Infinity', ['2', '3']]) {
    const result = getPagination({ page, pageSize: '10' })
    assert.equal(Number.isInteger(result.skip), true)
    assert.equal(Number.isInteger(result.take), true)
    assert.ok(result.page >= 1)
  }
  const fractional = getPagination({ page: '2.9', pageSize: '10.9' })
  assert.equal(fractional.page, 2)
  assert.equal(fractional.pageSize, 10)
  assert.equal(fractional.skip, 10)
})

test('超大页码被限制在 Prisma Int 可接受范围内', () => {
  const result = getPagination({ page: '999999999999999999999999', pageSize: '100' })
  assert.ok(result.skip <= 2_147_483_647)
  assert.ok(Number.isSafeInteger(result.skip))
})

test('可选分页在完全未传参数时保持不分页', () => {
  assert.equal(getOptionalPagination({}), null)
  assert.ok(getOptionalPagination({ page: '1' }))
})
