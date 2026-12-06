import { cleanup } from '@testing-library/react'
import { AxiosError } from 'axios'
import type { AxiosResponse } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import { api } from '../src/api/client.ts'
import { salesApi, SalesApiError } from '../src/services/sales.ts'

describe('sales API', () => {
  const previousAdapter = api.defaults.adapter

  afterEach(() => {
    cleanup()
    api.defaults.adapter = previousAdapter
  })

  it('posts the documented payload to the authenticated sales endpoint', async () => {
    const requests: Array<{
      url?: string
      method?: string
      data?: unknown
      withCredentials?: boolean
      withXSRFToken?: boolean
      headers?: { get: (name: string) => unknown }
    }> = []
    api.defaults.adapter = async (config) => {
      requests.push(config)
      const body = config.url === '/api/sales'
        ? {
            message: 'Sale completed successfully',
            data: {
              sale_number: 'SALE-55', total_amount: '21.25', payment_method: 'OTHER', status: 'COMPLETED',
              items: [{ product_id: 7, product_name: 'Mouse', quantity: 1, unit_price: '21.25', subtotal: '21.25' }],
            },
          }
        : ''
      return { data: body, status: config.url === '/api/sales' ? 201 : 204, statusText: 'OK', headers: {}, config }
    }

    const sale = await salesApi.create({
      payment_method: 'OTHER',
      items: [{ product_id: 7, quantity: 1 }],
    }, 'checkout-key-1')

    expect(sale.sale_number).toBe('SALE-55')
    expect(requests.map((request) => request.url)).toEqual(['/sanctum/csrf-cookie', '/api/sales'])
    expect(requests[1].method).toBe('post')
    expect(requests[1].withCredentials).toBe(true)
    expect(requests[1].withXSRFToken).toBe(true)
    expect(requests[1].headers?.get('Idempotency-Key')).toBe('checkout-key-1')
    expect(JSON.parse(String(requests[1].data))).toEqual({
      payment_method: 'OTHER',
      items: [{ product_id: 7, quantity: 1 }],
    })
    expect(String(requests[1].data)).not.toMatch(/price|total/i)
  })

  it('marks network timeouts as uncertain and does not automatically retry', async () => {
    let postCount = 0
    api.defaults.adapter = async (config) => {
      if (config.url === '/sanctum/csrf-cookie') {
        return { data: '', status: 204, statusText: 'OK', headers: {}, config }
      }
      postCount += 1
      throw new AxiosError('Timed out', 'ECONNABORTED', config)
    }

    await expect(salesApi.create({ payment_method: 'CASH', items: [{ product_id: 7, quantity: 1 }] }, 'checkout-key-1'))
      .rejects.toMatchObject({ kind: 'uncertain' } satisfies Partial<SalesApiError>)
    expect(postCount).toBe(1)
  })

  it('accepts a confirmed receipt replayed with HTTP 200', async () => {
    api.defaults.adapter = async (config) => {
      if (config.url === '/sanctum/csrf-cookie') {
        return { data: '', status: 204, statusText: 'OK', headers: {}, config }
      }
      return {
        data: {
          message: 'Sale completed successfully',
          data: {
            sale_number: 'SALE-55', total_amount: '21.25', payment_method: 'CASH', status: 'COMPLETED',
            items: [{ product_id: 7, product_name: 'Mouse', quantity: 1, unit_price: '21.25', subtotal: '21.25' }],
          },
        }, status: 200, statusText: 'OK', headers: {}, config,
      }
    }

    await expect(salesApi.create({ payment_method: 'CASH', items: [{ product_id: 7, quantity: 1 }] }, 'checkout-key-1'))
      .resolves.toMatchObject({ sale_number: 'SALE-55' })
  })

  it('reports idempotency key conflicts as definite checkout errors', async () => {
    api.defaults.adapter = async (config) => {
      if (config.url === '/sanctum/csrf-cookie') {
        return { data: '', status: 204, statusText: 'OK', headers: {}, config }
      }
      const response: AxiosResponse = {
        data: { message: 'This idempotency key has already been used for a different checkout.' },
        status: 409, statusText: 'Conflict', headers: {}, config,
      }
      throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response)
    }

    await expect(salesApi.create({ payment_method: 'CASH', items: [{ product_id: 7, quantity: 1 }] }, 'checkout-key-1'))
      .rejects.toMatchObject({ kind: 'conflict', message: 'This idempotency key has already been used for a different checkout.' })
  })

  it('marks malformed success and unexpected server responses as uncertain', async () => {
    for (const status of [201, 500]) {
      api.defaults.adapter = async (config) => {
        if (config.url === '/sanctum/csrf-cookie') {
          return { data: '', status: 204, statusText: 'OK', headers: {}, config }
        }
        const response: AxiosResponse = {
          data: status === 201 ? { message: 'Created', data: { sale_number: 'SALE-56' } } : { message: 'Server error' },
          status, statusText: 'Unexpected response', headers: {}, config,
        }
        if (status === 500) throw new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, response)
        return response
      }

      await expect(salesApi.create({ payment_method: 'CASH', items: [{ product_id: 7, quantity: 1 }] }, 'checkout-key-1'))
        .rejects.toMatchObject({ kind: 'uncertain' } satisfies Partial<SalesApiError>)
    }
  })

  it('maps Laravel validation and insufficient-stock responses for the checkout UI', async () => {
    const errors = [
      {
        message: 'Validation failed',
        errors: { 'items.0.quantity': ['The quantity must be at least 1.'] },
      },
      {
        message: 'Insufficient stock',
        errors: { items: ['Mouse: Only 0 units are available.'] },
      },
    ]

    for (const body of errors) {
      api.defaults.adapter = async (config) => {
        if (config.url === '/sanctum/csrf-cookie') {
          return { data: '', status: 204, statusText: 'OK', headers: {}, config }
        }
        const response: AxiosResponse = {
          data: body, status: 422, statusText: 'Unprocessable Entity', headers: {}, config,
        }
        throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response)
      }

      await expect(salesApi.create({ payment_method: 'CASH', items: [{ product_id: 7, quantity: 1 }] }, 'checkout-key-1'))
        .rejects.toMatchObject({
        name: 'SalesApiError',
        kind: 'validation',
        message: body.message,
        fieldErrors: body.errors,
      } satisfies Partial<SalesApiError>)
    }
  })
})
