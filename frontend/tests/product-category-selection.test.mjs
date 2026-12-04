import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveProductCategory } from '../src/components/productCategorySelection.ts'

test('a product category missing from a stale list leaves the edit unselected', () => {
  const options = [{ id: 1 }, { id: 3 }]
  assert.equal(resolveProductCategory(options, 2), '')
  assert.equal(resolveProductCategory(options, 3), 3)
})

test('a known product category is preselected while a new product starts unselected', () => {
  const options = [{ id: 1 }, { id: 2 }]
  assert.equal(resolveProductCategory(options, 2), 2)
  assert.equal(resolveProductCategory(options, ''), '')
})
