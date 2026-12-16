import assert from 'node:assert/strict'
import test from 'node:test'
import { AxiosError } from 'axios'
import { api } from '../src/api/client.ts'
import { categoriesApi } from '../src/services/categories.ts'
import { productsApi } from '../src/services/products.ts'

const category = { id: 7, name: 'Accessories' }
const input = {
  name: 'Mouse', category_id: 7, sku: 'M-1', barcode: '000123',
  cost_price: '12.00', selling_price: '20.00', minimum_stock_level: 2,
}
const product = { ...input, id: 8, quantity: 0 }

function response(config, data = {}, status = 200) {
  return { data, status, statusText: '', headers: {}, config }
}

function httpError(config, status, body = {}) {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response(config, body, status))
}

async function withAdapter(adapter, verify) {
  const previous = api.defaults.adapter
  api.defaults.adapter = adapter
  try {
    await verify()
  } finally {
    api.defaults.adapter = previous
  }
}

test('catalog reads keep search text and cancellation signals on the shared client', async () => {
  const controller = new AbortController()
  const calls = []
  await withAdapter(async (config) => {
    calls.push(config)
    return response(config, { data: config.url === '/api/categories' ? [category] : [product] })
  }, async () => {
    assert.deepEqual(await categoriesApi.list(controller.signal), [category])
    assert.deepEqual(await productsApi.list(controller.signal, ' 000123 '), [product])
    await productsApi.list(undefined, ' ')
  })
  assert.equal(calls[0].signal, controller.signal)
  assert.equal(calls[1].signal, controller.signal)
  assert.equal(calls[1].withCredentials, true)
  assert.deepEqual(calls[1].params, { search: '000123' })
  assert.equal(calls[2].params, undefined)
})

test('category create and rename and product create prepare CSRF before each write', async () => {
  const calls = []
  await withAdapter(async (config) => {
    calls.push(config)
    if (config.url === '/sanctum/csrf-cookie') return response(config, {}, 204)
    return response(config, { data: config.url === '/api/products' ? product : category })
  }, async () => {
    assert.deepEqual(await categoriesApi.create(category.name), category)
    assert.deepEqual(await categoriesApi.update(category.id, category.name), category)
    assert.deepEqual(await productsApi.create(input), product)
  })
  assert.deepEqual(calls.map(({ method, url }) => [method, url]), [
    ['get', '/sanctum/csrf-cookie'], ['post', '/api/categories'],
    ['get', '/sanctum/csrf-cookie'], ['put', '/api/categories/7'],
    ['get', '/sanctum/csrf-cookie'], ['post', '/api/products'],
  ])
  assert.deepEqual(JSON.parse(calls[3].data), { name: category.name })
  assert.deepEqual(JSON.parse(calls[5].data), input)
  assert.ok(calls.every(({ withCredentials, withXSRFToken }) => withCredentials && withXSRFToken))
})

test('product and category deletion prepare CSRF and use their DELETE endpoints', async () => {
  const calls = []
  await withAdapter(async (config) => {
    calls.push(config)
    if (config.url === '/sanctum/csrf-cookie') return response(config, {}, 204)
    return response(config, { data: null })
  }, async () => {
    await productsApi.delete(product.id)
    await categoriesApi.delete(category.id)
  })
  assert.deepEqual(calls.map(({ method, url }) => [method, url]), [
    ['get', '/sanctum/csrf-cookie'], ['delete', '/api/products/8'],
    ['get', '/sanctum/csrf-cookie'], ['delete', '/api/categories/7'],
  ])
  assert.ok(calls.every(({ withCredentials, withXSRFToken }) => withCredentials && withXSRFToken))
})

test('category deletion preserves the backend explanation for a 409 conflict', async () => {
  const message = 'This category still has products assigned. Reassign the products before deleting the category.'
  await withAdapter(async (config) => {
    if (config.url === '/sanctum/csrf-cookie') return response(config, {}, 204)
    throw httpError(config, 409, { message })
  }, async () => {
    await assert.rejects(categoriesApi.delete(category.id), { status: 409, message })
  })
})

test('product updates use the authenticated PUT endpoint and distinguish an omitted barcode from null', async () => {
  const calls = []
  const { barcode, ...editable } = input
  await withAdapter(async (config) => {
    calls.push(config)
    if (config.url === '/sanctum/csrf-cookie') return response(config, {}, 204)
    return response(config, { data: { ...product, ...JSON.parse(config.data) } })
  }, async () => {
    assert.equal((await productsApi.update(product.id, editable)).barcode, barcode)
    assert.equal((await productsApi.update(product.id, { ...editable, barcode: null })).barcode, null)
    assert.equal((await productsApi.update(product.id, { ...editable, barcode: '000742' })).barcode, '000742')
  })
  assert.deepEqual(calls.map(({ method, url }) => [method, url]), [
    ['get', '/sanctum/csrf-cookie'], ['put', '/api/products/8'],
    ['get', '/sanctum/csrf-cookie'], ['put', '/api/products/8'],
    ['get', '/sanctum/csrf-cookie'], ['put', '/api/products/8'],
  ])
  assert.deepEqual(JSON.parse(calls[1].data), editable)
  assert.deepEqual(JSON.parse(calls[3].data), { ...editable, barcode: null })
  assert.ok(calls.every(({ withCredentials, withXSRFToken }) => withCredentials && withXSRFToken))
})

test('a failed product update preserves Laravel field errors and does not replay the write', async () => {
  const errors = { sku: ['This SKU is already in use.'], barcode: ['This barcode is already in use.'] }
  let writes = 0
  await withAdapter(async (config) => {
    if (config.method === 'get') return response(config, {}, 204)
    writes += 1
    throw httpError(config, 422, { message: 'Invalid input.', errors })
  }, async () => {
    await assert.rejects(productsApi.update(product.id, input), { status: 422, message: 'Invalid input.', errors })
  })
  assert.equal(writes, 1)
})

test('Laravel field validation and forbidden responses reach the catalog caller', async () => {
  const errors = { sku: ['This SKU is already in use.'], barcode: ['This barcode is already in use.'] }
  await withAdapter(async (config) => {
    if (config.method === 'get') return response(config)
    if (config.url === '/api/categories/7') throw httpError(config, 403, { message: 'Access denied.' })
    throw httpError(config, 422, { message: 'Invalid input.', errors })
  }, async () => {
    await assert.rejects(productsApi.create(input), { status: 422, message: 'Invalid input.', errors })
    await assert.rejects(categoriesApi.update(7, category.name), { status: 403, message: 'Access denied.' })
  })
})

test('canceled reads remain cancellations and network failures surface a connection error', async () => {
  const controller = new AbortController()
  controller.abort()
  await withAdapter(async (config) => {
    throw new AxiosError('Network Error', 'ERR_NETWORK', config)
  }, async () => {
    await assert.rejects(productsApi.list(controller.signal, 'mouse'), { code: 'ERR_CANCELED' })
    await assert.rejects(categoriesApi.list(), { status: 0, message: /Cannot reach the server/ })
  })
})

test('a 419 probes the session and never replays the write', async () => {
  for (const sessionStatus of [200, 401]) {
    const calls = []
    await withAdapter(async (config) => {
      calls.push(config.url)
      if (config.url === '/sanctum/csrf-cookie') return response(config)
      if (config.url === '/api/user') {
        if (sessionStatus === 401) throw httpError(config, 401)
        return response(config, { id: 1 })
      }
      throw httpError(config, 419)
    }, async () => {
      const expected = sessionStatus === 401
        ? { status: 401, message: /session expired/ }
        : { status: 419, message: /security token/ }
      await assert.rejects(productsApi.create(input), expected)
    })
    assert.deepEqual(calls, ['/sanctum/csrf-cookie', '/api/products', '/api/user'])
  }
})

test('an expired session during product editing is reported as a session failure', async () => {
  const calls = []
  await withAdapter(async (config) => {
    calls.push(config.url)
    if (config.url === '/sanctum/csrf-cookie') return response(config, {}, 204)
    if (config.url === '/api/user') throw httpError(config, 401)
    throw httpError(config, 419)
  }, async () => {
    await assert.rejects(productsApi.update(product.id, input), { status: 401, message: /session expired/ })
  })
  assert.deepEqual(calls, ['/sanctum/csrf-cookie', '/api/products/8', '/api/user'])
})

test('unauthenticated reads report 401 without probing or retrying the request', async () => {
  const calls = []
  await withAdapter(async (config) => {
    calls.push(config.url)
    throw httpError(config, 401)
  }, async () => {
    await assert.rejects(categoriesApi.list(), { status: 401 })
  })
  assert.deepEqual(calls, ['/api/categories'])
})
