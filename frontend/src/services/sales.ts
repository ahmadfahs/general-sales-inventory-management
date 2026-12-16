import { api, ensureCsrfCookie, toApiError } from '../api/client.ts'
import { classifySessionFailure } from '../api/auth.ts'
import type { FieldErrors } from '../api/types.ts'
import { isAxiosError } from 'axios'

export type PaymentMethod = 'CASH' | 'CARD' | 'OTHER'

export interface CreateSaleItem {
  product_id: number
  quantity: number
}

/** Prices and totals are deliberately absent: Laravel calculates authoritative amounts. */
export interface CreateSalePayload {
  payment_method: PaymentMethod
  items: CreateSaleItem[]
}

export interface SaleItem {
  product_id: number
  product_name: string
  quantity: number
  unit_price: string
  subtotal: string
}

export interface Sale {
  sale_number: string
  total_amount: string
  payment_method: PaymentMethod
  status: string
  items: SaleItem[]
}

/** Read-only history fields returned by SCRUM-34. Prices remain saved sale values. */
export interface CompletedSale extends Sale {
  id: number
  transaction_date: string
}

export interface SaleHistoryPage {
  data: CompletedSale[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
}

export interface SalesHistoryApi {
  list: (page: number, signal?: AbortSignal) => Promise<SaleHistoryPage>
  getById: (id: number, signal?: AbortSignal) => Promise<CompletedSale>
}

export type SalesHistoryFailureKind = 'not_found' | 'unauthenticated' | 'request'

export class SalesHistoryApiError extends Error {
  readonly kind: SalesHistoryFailureKind

  constructor(kind: SalesHistoryFailureKind, message: string) {
    super(message)
    this.name = 'SalesHistoryApiError'
    this.kind = kind
  }
}

const seededSales: CompletedSale[] = [
  {
    id: 204, sale_number: 'SALE-204', transaction_date: '2026-12-06T14:24:00+02:00',
    total_amount: '82.48', payment_method: 'CARD', status: 'COMPLETED',
    items: [
      { product_id: 1, product_name: 'Wireless Mouse', quantity: 2, unit_price: '19.99', subtotal: '39.98' },
      { product_id: 2, product_name: 'Mechanical Keyboard', quantity: 1, unit_price: '42.50', subtotal: '42.50' },
    ],
  },
  {
    id: 203, sale_number: 'SALE-203', transaction_date: '2026-12-06T11:08:00+02:00',
    total_amount: '12.00', payment_method: 'CASH', status: 'COMPLETED',
    items: [{ product_id: 8, product_name: 'USB-C Cable', quantity: 2, unit_price: '6.00', subtotal: '12.00' }],
  },
  {
    id: 202, sale_number: 'SALE-202', transaction_date: '2026-12-05T16:42:00+02:00',
    total_amount: '149.00', payment_method: 'OTHER', status: 'COMPLETED',
    items: [{ product_id: 12, product_name: 'Portable SSD 1TB', quantity: 1, unit_price: '149.00', subtotal: '149.00' }],
  },
  {
    id: 201, sale_number: 'SALE-201', transaction_date: '2026-12-05T09:31:00+02:00',
    total_amount: '35.98', payment_method: 'CASH', status: 'COMPLETED',
    items: [{ product_id: 6, product_name: 'Desk Mat', quantity: 2, unit_price: '17.99', subtotal: '35.98' }],
  },
  {
    id: 200, sale_number: 'SALE-200', transaction_date: '2026-12-04T13:05:00+02:00',
    total_amount: '24.50', payment_method: 'CARD', status: 'COMPLETED',
    items: [{ product_id: 9, product_name: 'HDMI Adapter', quantity: 1, unit_price: '24.50', subtotal: '24.50' }],
  },
  {
    id: 199, sale_number: 'SALE-199', transaction_date: '2026-12-03T10:16:00+02:00',
    total_amount: '58.00', payment_method: 'OTHER', status: 'COMPLETED',
    items: [{ product_id: 14, product_name: 'Webcam', quantity: 1, unit_price: '58.00', subtotal: '58.00' }],
  },
]

/** Mock completed sales remain available for screen tests and offline UI states. */
export const mockSalesHistoryApi: SalesHistoryApi = {
  async list(page, signal) {
    if (signal?.aborted) throw new DOMException('Request aborted', 'AbortError')
    const perPage = 5
    const start = (page - 1) * perPage
    return {
      data: seededSales.slice(start, start + perPage),
      meta: {
        current_page: page,
        last_page: Math.max(1, Math.ceil(seededSales.length / perPage)),
        per_page: perPage,
        total: seededSales.length,
      },
    }
  },
  async getById(id, signal) {
    if (signal?.aborted) throw new DOMException('Request aborted', 'AbortError')
    const sale = seededSales.find((item) => item.id === id)
    if (!sale) throw new SalesHistoryApiError('not_found', 'This sale could not be found.')
    return sale
  },
}

function isSaleHistoryPage(value: unknown): value is SaleHistoryPage {
  if (typeof value !== 'object' || value === null) return false
  const page = value as Partial<SaleHistoryPage>
  return Array.isArray(page.data) && typeof page.meta === 'object' && page.meta !== null
    && Number.isInteger(page.meta.current_page) && Number.isInteger(page.meta.last_page)
    && Number.isInteger(page.meta.per_page) && Number.isInteger(page.meta.total)
}

function isCompletedSale(value: unknown): value is CompletedSale {
  if (typeof value !== 'object' || value === null) return false
  const sale = value as Partial<CompletedSale>
  return Number.isSafeInteger(sale.id) && typeof sale.transaction_date === 'string'
    && isSale(value)
}

/** Adapt the backend's `date` field to the UI's `transaction_date` name. */
function withTransactionDate(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value
  const sale = value as Record<string, unknown>
  return {
    ...sale,
    transaction_date: sale.transaction_date ?? sale.date,
  }
}

/** HTTP adapter for the SCRUM-34 GET endpoints; supports Laravel's usual data envelope. */
export const httpSalesHistoryApi: SalesHistoryApi = {
  async list(page, signal) {
    try {
      const response = await api.get<SaleHistoryPage & { message?: string }>('/api/sales', { params: { page }, signal })
      if (!isSaleHistoryPage(response.data)) throw new SalesHistoryApiError('request', 'The sales history response was invalid.')
      return {
        data: response.data.data.map((sale) => withTransactionDate(sale) as CompletedSale),
        meta: response.data.meta,
      }
    } catch (error) {
      throw normalizeSalesHistoryError(error)
    }
  },
  async getById(id, signal) {
    try {
      const response = await api.get<{ data?: CompletedSale } | CompletedSale>(`/api/sales/${id}`, { signal })
      const sale = typeof response.data === 'object' && response.data !== null && 'data' in response.data
        ? response.data.data : response.data
      const normalizedSale = withTransactionDate(sale)
      if (!isCompletedSale(normalizedSale)) throw new SalesHistoryApiError('request', 'The sale details response was invalid.')
      return normalizedSale
    } catch (error) {
      throw normalizeSalesHistoryError(error)
    }
  },
}

function normalizeSalesHistoryError(error: unknown): SalesHistoryApiError {
  if (error instanceof SalesHistoryApiError) return error
  if (isAxiosError(error) && error.response?.status === 404) {
    return new SalesHistoryApiError('not_found', 'This sale could not be found.')
  }
  const failure = toApiError(error)
  if (failure.kind === 'unauthenticated') return new SalesHistoryApiError('unauthenticated', failure.message)
  return new SalesHistoryApiError('request', failure.message)
}

// The real endpoint is used by the app; the mock stays injectable for tests.
export const salesHistoryApi: SalesHistoryApi = httpSalesHistoryApi

interface SaleResponse {
  message: string
  data: Sale
}

function isSale(value: unknown): value is Sale {
  if (typeof value !== 'object' || value === null) return false
  const sale = value as Partial<Sale>
  const validAmount = (amount: unknown) => {
    if (typeof amount !== 'string') return false
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount)
    if (!match) return false
    return Number.isSafeInteger(Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')))
  }
  return typeof sale.sale_number === 'string' && sale.sale_number.trim().length > 0
    && validAmount(sale.total_amount)
    && (sale.payment_method === 'CASH' || sale.payment_method === 'CARD' || sale.payment_method === 'OTHER')
    && sale.status === 'COMPLETED'
    && Array.isArray(sale.items) && sale.items.length > 0
    && sale.items.every((item) => typeof item.product_id === 'number'
      && Number.isSafeInteger(item.product_id) && item.product_id > 0
      && typeof item.product_name === 'string'
      && Number.isSafeInteger(item.quantity) && item.quantity > 0
      && validAmount(item.unit_price)
      && validAmount(item.subtotal))
}

export interface SalesApi {
  create: (payload: CreateSalePayload, idempotencyKey: string) => Promise<Sale>
}

export type SalesFailureKind = 'validation' | 'conflict' | 'unauthenticated' | 'uncertain'

export class SalesApiError extends Error {
  constructor(kind: SalesFailureKind, message: string, fieldErrors: FieldErrors = {}) {
    super(message)
    this.name = 'SalesApiError'
    this.kind = kind
    this.fieldErrors = fieldErrors
  }

  readonly kind: SalesFailureKind
  readonly fieldErrors: FieldErrors
}

/** Send only the documented checkout fields through the shared Sanctum client. */
export const salesApi: SalesApi = {
  async create(payload, idempotencyKey) {
    try {
      await ensureCsrfCookie()
      const response = await api.post<SaleResponse>('/api/sales', payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
      const sale = response.data?.data
      // A replay can return 200; a newly created sale returns 201. Both carry the receipt.
      if ((response.status !== 200 && response.status !== 201) || !isSale(sale)) {
        throw new SalesApiError('uncertain', 'The sale may already have been completed. Verify it before retrying.')
      }
      return sale
    } catch (error) {
      if (error instanceof SalesApiError) throw error
      if (typeof error === 'object' && error !== null && 'response' in error
        && typeof error.response === 'object' && error.response !== null
        && 'status' in error.response && error.response.status === 409) {
        const message = 'data' in error.response && typeof error.response.data === 'object'
          && error.response.data !== null && 'message' in error.response.data
          && typeof error.response.data.message === 'string'
          ? error.response.data.message
          : 'This checkout key belongs to a different sale. Review the cart and try again.'
        throw new SalesApiError('conflict', message)
      }
      const apiError = toApiError(error)
      if (apiError.kind === 'unauthenticated') {
        throw new SalesApiError('unauthenticated', apiError.message)
      }
      if (apiError.kind === 'validation') {
        throw new SalesApiError('validation', apiError.message, apiError.fieldErrors)
      }

      // Sanctum may return 419 for an expired session or a stale CSRF token.
      const isCsrfFailure = typeof error === 'object' && error !== null
        && 'response' in error && typeof error.response === 'object' && error.response !== null
        && 'status' in error.response && error.response.status === 419
      if (isCsrfFailure) {
        const failure = await classifySessionFailure(error)
        if (failure === 'expired') {
          throw new SalesApiError('unauthenticated', 'Your session expired. Sign in again to continue.')
        }
        if (failure === 'csrf') {
          throw new SalesApiError('validation', 'The security token could not be verified. Reload before trying again.')
        }
        throw new SalesApiError('unauthenticated', 'Could not verify your session. Reload before trying again.')
      }

      throw new SalesApiError('uncertain', 'The sale may already have been completed. Verify it before retrying.')
    }
  },
}
