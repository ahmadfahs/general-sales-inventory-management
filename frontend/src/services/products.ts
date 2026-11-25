export interface ProductInput {
  name: string
  category_id: number
  sku: string
  barcode?: string
  cost_price: string
  selling_price: string
  minimum_stock_level: number
}

export interface Product extends Omit<ProductInput, 'barcode'> {
  id: number
  barcode: string | null
  description: string | null
  quantity: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export class ProductApiError extends Error {
  readonly errors: Record<string, string[]>

  constructor(message: string, errors: Record<string, string[]> = {}) {
    super(message)
    this.name = 'ProductApiError'
    this.errors = errors
  }
}

export interface ProductsApi {
  list: (signal?: AbortSignal) => Promise<Product[]>
  create: (input: ProductInput) => Promise<Product>
}

export function createProductsApi(request: typeof fetch = fetch, baseUrl = '/api'): ProductsApi {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/products`

  async function send<T>(options: RequestInit): Promise<T> {
    const response = await request(endpoint, {
      ...options,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })
    const body = await response.json().catch(() => null)

    if (response.status === 401 || response.status === 419) {
      throw new ProductApiError('Please sign in again to manage products.')
    }
    if (!response.ok) {
      const message = response.status === 422 && typeof body?.message === 'string'
        ? body.message
        : 'The product request failed. Please try again.'
      throw new ProductApiError(message, response.status === 422 ? body?.errors : undefined)
    }
    if (body === null || typeof body !== 'object' || !('data' in body)) {
      throw new ProductApiError('The server returned an unexpected product response.')
    }

    return body.data as T
  }

  return {
    list: (signal) => send<Product[]>({ signal }),
    create: (input) => send<Product>({ method: 'POST', body: JSON.stringify(input) }),
  }
}

export const productsApi = createProductsApi()
