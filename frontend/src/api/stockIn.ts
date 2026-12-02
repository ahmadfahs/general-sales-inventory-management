import { api, ensureCsrfCookie } from './client.ts'
import type { Product } from '../services/products'

export interface StockInPayload {
  receipt_id: string
  product_id: number
  quantity: number
}

// This endpoint returns its receipt at the top level, without a data wrapper.
export interface StockInReceipt {
  message: string
  product: string
  quantity_before: number
  quantity_received: number
  quantity_after: number
  movement_id: number
}

export async function listStockInProducts(signal?: AbortSignal): Promise<Product[]> {
  const response = await api.get<{ data: Product[] }>('/api/products', { signal })
  return response.data.data.filter((product) => !product.deleted_at)
}

export async function receiveStock(payload: StockInPayload): Promise<StockInReceipt> {
  await ensureCsrfCookie()
  const response = await api.post<StockInReceipt>('/api/stock-in', payload)
  return response.data
}
