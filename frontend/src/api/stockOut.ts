import { api, ensureCsrfCookie } from './client.ts'
import type { Product } from '../services/products'

export interface StockOutPayload {
  submission_id: string
  product_id: number
  quantity: number
  reason?: string
}

export interface StockOutReceipt {
  message: string
  product: string
  quantity_before: number
  quantity_removed: number
  quantity_after: number
  movement_id: number
}

export async function listStockOutProducts(signal?: AbortSignal): Promise<Product[]> {
  const response = await api.get<{ data: Product[] }>('/api/products', { signal })
  return response.data.data.filter((product) => !product.deleted_at)
}

export async function removeStock(payload: StockOutPayload): Promise<StockOutReceipt> {
  await ensureCsrfCookie()
  const response = await api.post<StockOutReceipt>('/api/stock-out', payload)
  return response.data
}
