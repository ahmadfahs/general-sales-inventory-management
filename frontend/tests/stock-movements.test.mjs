import assert from 'node:assert/strict'
import test from 'node:test'
import { AxiosError } from 'axios'
import { api, toApiError } from '../src/api/client.ts'
import { listStockMovements } from '../src/api/stockMovements.ts'

test('history requests the selected page with session cookies and preserves saved quantities', async () => {
  const original = api.defaults.adapter
  const controller = new AbortController()
  const page = { data: [{ id: 42, type: 'stock_in', quantity: 5, quantity_before: 10, quantity_after: 15,
    reference: 'receipt-42',
    created_at: '2026-12-02T12:00:00+00:00', product: { id: 7, name: 'Keyboard', sku: 'KEY-7', deleted: true },
    user: { id: 1, name: 'Employee' } }], meta: { current_page: 2, last_page: 2, per_page: 25, total: 26 } }
  api.defaults.adapter = async (config) => {
    assert.equal(config.method, 'get')
    assert.equal(config.url, '/api/inventory/movements')
    assert.deepEqual(config.params, { page: 2 })
    assert.equal(config.withCredentials, true)
    assert.equal(config.signal, controller.signal)
    return { data: page, status: 200, statusText: 'OK', headers: {}, config }
  }
  try {
    assert.deepEqual(await listStockMovements(2, {}, controller.signal), page)
  } finally { api.defaults.adapter = original }
})

test('history requests send all selected filters with the requested page', async () => {
  const original = api.defaults.adapter
  const filters = { product_id: 7, type: 'stock_in', from_date: '2026-12-01', to_date: '2026-12-03' }
  const page = { data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } }
  api.defaults.adapter = async (config) => {
    assert.deepEqual(config.params, { page: 1, ...filters })
    return { data: page, status: 200, statusText: 'OK', headers: {}, config }
  }
  try { assert.deepEqual(await listStockMovements(1, filters), page) }
  finally { api.defaults.adapter = original }
})

test('empty history starts on page one and preserves pagination metadata', async () => {
  const original = api.defaults.adapter
  const page = { data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } }
  api.defaults.adapter = async (config) => {
    assert.deepEqual(config.params, { page: 1 })
    return { data: page, status: 200, statusText: 'OK', headers: {}, config }
  }
  try { assert.deepEqual(await listStockMovements(), page) }
  finally { api.defaults.adapter = original }
})

test('unauthenticated history requests preserve the error used for login redirection', async () => {
  const original = api.defaults.adapter
  api.defaults.adapter = async (config) => {
    throw new AxiosError('Unauthenticated', 'ERR_BAD_REQUEST', config, null, {
      data: { message: 'Unauthenticated.' }, status: 401, statusText: 'Unauthorized', headers: {}, config,
    })
  }
  try {
    await assert.rejects(listStockMovements(), (error) => {
      assert.equal(toApiError(error).kind, 'unauthenticated')
      return true
    })
  } finally { api.defaults.adapter = original }
})
