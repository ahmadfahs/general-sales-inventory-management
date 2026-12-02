import assert from 'node:assert/strict'
import test from 'node:test'
import { validateStockIn } from '../src/features/inventory/validateStockIn.ts'
import { AxiosError } from 'axios'
import { api, toApiError } from '../src/api/client.ts'
import { listStockInProducts, receiveStock } from '../src/api/stockIn.ts'
import { prepareStockInSubmission, loadStockInSubmission, saveStockInSubmission } from '../src/features/inventory/stockInSubmission.ts'

test('accepts receiving stock for an active product, including one with zero available stock', () => {
  assert.deepEqual(validateStockIn('7', '5', [7]), {})
})

test('rejects missing and stale product selections', () => {
  for (const product of ['', '99', 'invalid']) {
    assert.ok(validateStockIn(product, '5', [7]).product_id)
  }
})

test('rejects empty, non-positive, fractional, exponential, and unsafe quantities', () => {
  for (const quantity of ['', ' ', '0', '-1', '1.5', '1e3', 'Infinity', 'abc', '9007199254740992']) {
    assert.ok(validateStockIn('7', quantity, [7]).quantity, quantity)
  }
})

test('reports both invalid fields and accepts whole numbers with surrounding whitespace', () => {
  assert.equal(Object.keys(validateStockIn('', '0', [7])).length, 2)
  assert.deepEqual(validateStockIn('7', ' 12 ', [7]), {})
})

test('stock receipt uses CSRF and session cookies and reads the actual unwrapped response', async () => {
  const originalAdapter = api.defaults.adapter
  const calls = []
  const receipt = { message: 'Stock received successfully.', product: 'Keyboard', quantity_before: 10,
    quantity_received: 5, quantity_after: 15, movement_id: 42 }
  api.defaults.adapter = async (config) => {
    calls.push(config)
    return { data: config.method === 'post' ? receipt : {}, status: config.method === 'post' ? 201 : 204,
      statusText: 'OK', headers: {}, config }
  }
  try {
    const payload = prepareStockInSubmission(7, 5, null)
    assert.deepEqual(await receiveStock(payload), receipt)
    assert.deepEqual(calls.map(({ method, url }) => [method, url]), [
      ['get', '/sanctum/csrf-cookie'], ['post', '/api/stock-in'],
    ])
    assert.deepEqual(JSON.parse(calls[1].data), payload)
    assert.equal(calls[1].withCredentials, true)
    assert.equal(calls[1].withXSRFToken, true)
  } finally {
    api.defaults.adapter = originalAdapter
  }
})

test('product selection excludes deleted products but includes products with no stock', async () => {
  const originalAdapter = api.defaults.adapter
  const active = { id: 7, name: 'Keyboard', quantity: 0, deleted_at: null }
  api.defaults.adapter = async (config) => ({ data: { data: [active, { id: 8, deleted_at: '2026-12-01' }] },
    status: 200, statusText: 'OK', headers: {}, config })
  try {
    assert.deepEqual(await listStockInProducts(), [active])
  } finally {
    api.defaults.adapter = originalAdapter
  }
})

test('rejected writes preserve Laravel field errors and are never automatically retried', async () => {
  const originalAdapter = api.defaults.adapter
  let writes = 0
  api.defaults.adapter = async (config) => {
    if (config.method === 'get') return { data: {}, status: 204, statusText: 'OK', headers: {}, config }
    writes += 1
    throw new AxiosError('Validation failed', 'ERR_BAD_REQUEST', config, null, {
      data: { message: 'Invalid input.', errors: { product_id: ['The selected product does not exist.'] } },
      status: 422, statusText: 'Unprocessable Content', headers: {}, config,
    })
  }
  try {
    await assert.rejects(receiveStock(prepareStockInSubmission(99, 5, null)), (error) => {
      assert.equal(toApiError(error).kind, 'validation')
      assert.deepEqual(toApiError(error).fieldErrors.product_id, ['The selected product does not exist.'])
      return true
    })
    assert.equal(writes, 1)
  } finally {
    api.defaults.adapter = originalAdapter
  }
})

test('a retry keeps the same receipt ID; a different or completed receipt gets a new ID', () => {
  const first = prepareStockInSubmission(7, 5, null)
  assert.match(first.receipt_id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.deepEqual(prepareStockInSubmission(7, 5, first), first)
  assert.notEqual(prepareStockInSubmission(8, 5, first).receipt_id, first.receipt_id)
  assert.notEqual(prepareStockInSubmission(7, 6, first).receipt_id, first.receipt_id)
  assert.notEqual(prepareStockInSubmission(7, 5, null).receipt_id, first.receipt_id)
})

test('pending receipt IDs survive reload, remain scoped to the user, and clear after confirmation', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  const data = new Map()
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  } })
  try {
    const first = prepareStockInSubmission(7, 5, null)
    saveStockInSubmission(1, first)
    assert.deepEqual(prepareStockInSubmission(7, 5, loadStockInSubmission(1)), first)
    assert.equal(loadStockInSubmission(2), null)
    saveStockInSubmission(1, null)
    assert.equal(loadStockInSubmission(1), null)
    data.set('stock-in-pending:1', 'broken JSON')
    assert.equal(loadStockInSubmission(1), null)
    data.set('stock-in-pending:1', JSON.stringify({ ...first, receipt_id: 'invalid' }))
    assert.equal(loadStockInSubmission(1), null)
  } finally {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original)
    else delete globalThis.sessionStorage
  }
})
