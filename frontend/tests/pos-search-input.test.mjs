import assert from 'node:assert/strict'
import test from 'node:test'
import { validateProductSearch } from '../src/features/pos/useProductSearch.ts'

test('blank search terms are normalized so the UI can show its empty-search prompt', () => {
  assert.deepEqual(validateProductSearch('   '), { term: '' })
})

test('search terms are trimmed before being sent to the existing API', () => {
  assert.deepEqual(validateProductSearch('  000123  '), { term: '000123' })
})

test('search validation rejects terms longer than Laravel accepts', () => {
  assert.deepEqual(validateProductSearch('x'.repeat(256)), {
    term: 'x'.repeat(256), error: 'Search must be 255 characters or fewer.',
  })
  assert.deepEqual(validateProductSearch('x'.repeat(255)), { term: 'x'.repeat(255) })
})
