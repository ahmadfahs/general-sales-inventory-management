import { api } from '../api/client.ts'
import { catalogRequest } from './catalogRequest.ts'
import type { CatalogResponse } from './catalogRequest.ts'

export interface Category {
  id: number
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

export interface CategoriesApi {
  list: (signal?: AbortSignal) => Promise<Category[]>
  create: (name: string) => Promise<Category>
  update: (id: number, name: string) => Promise<Category>
  delete: (id: number) => Promise<void>
}

const endpoint = '/api/categories'

export const categoriesApi: CategoriesApi = {
  list: (signal) => catalogRequest(() => api.get<CatalogResponse<Category[]>>(endpoint, { signal })),
  create: (name) => catalogRequest(() => api.post<CatalogResponse<Category>>(endpoint, { name }), true),
  update: (id, name) => catalogRequest(() => api.put<CatalogResponse<Category>>(`${endpoint}/${id}`, { name }), true),
  delete: async (id) => {
    await catalogRequest(() => api.delete<CatalogResponse<null>>(`${endpoint}/${id}`), true)
  },
}
