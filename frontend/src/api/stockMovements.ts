import { api } from './client.ts'

export interface StockMovement {
  id: number
  reference: string | null
  type: string
  reason: string | null
  quantity: number
  quantity_before: number
  quantity_after: number
  created_at: string | null
  product: { id: number; name: string; sku: string; deleted: boolean } | null
  user: { id: number; name: string } | null
}

export interface StockMovementFilters {
  product_id?: number
  type?: string
  from_date?: string
  to_date?: string
}

export interface StockMovementProduct {
  id: number
  name: string
  sku: string
}

export interface StockMovementsPage {
  data: StockMovement[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
}

export async function listStockMovements(page = 1, filters: StockMovementFilters = {}, signal?: AbortSignal): Promise<StockMovementsPage> {
  const response = await api.get<StockMovementsPage>('/api/inventory/movements', {
    params: { page, ...filters },
    signal,
  })
  return response.data
}

export async function listStockMovementProducts(signal?: AbortSignal): Promise<StockMovementProduct[]> {
  const response = await api.get<{ data: StockMovementProduct[] }>('/api/inventory/movement-products', { signal })
  return response.data.data
}
