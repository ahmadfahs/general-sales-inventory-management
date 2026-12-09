import { api } from '../api/client.ts'
import { catalogRequest } from './catalogRequest.ts'
import type { CatalogResponse } from './catalogRequest.ts'

export interface ProductInput {
  name: string
  category_id: number
  sku: string
  barcode?: string
  cost_price: string
  selling_price: string
  minimum_stock_level: number
}

/** Omit barcode to keep it, or send null to clear it. */
export type ProductUpdateInput = Omit<ProductInput, 'barcode'> & { barcode?: string | null }

export interface Product extends Omit<ProductInput, 'barcode'> {
  id: number
  barcode: string | null
  description: string | null
  quantity: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface ProductsApi {
  /** Fetch the default list or server-filtered matches. The signal lets callers cancel stale reads. */
  list: (signal?: AbortSignal, search?: string) => Promise<Product[]>
  create: (input: ProductInput) => Promise<Product>
  update: (id: number, input: ProductUpdateInput) => Promise<Product>
  delete: (id: number) => Promise<void>
}

const endpoint = '/api/products'

export const productsApi: ProductsApi = {
  list: (signal, search) => {
    const term = search?.trim()
    return catalogRequest(() => api.get<CatalogResponse<Product[]>>(endpoint, {
      signal,
      params: term ? { search: term } : undefined,
    }))
  },
  create: (input) => catalogRequest(() => api.post<CatalogResponse<Product>>(endpoint, input), true),
  update: (id, input) => catalogRequest(() => api.put<CatalogResponse<Product>>(`${endpoint}/${id}`, input), true),
  delete: async (id) => {
    await catalogRequest(() => api.delete<CatalogResponse<null>>(`${endpoint}/${id}`), true)
  },
}
