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
  /** Fetch the default list or server-filtered matches. The signal lets callers cancel stale reads. */
  list: (signal?: AbortSignal, search?: string) => Promise<Product[]>
  create: (input: ProductInput) => Promise<Product>
}

/**
 * Build a product service with an injectable fetch-compatible transport.
 * The API base defaults to the same-origin path forwarded to Laravel.
 */
export function createProductsApi(request: typeof fetch = fetch, baseUrl = '/api'): ProductsApi {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/products`

  async function send<T>(url: string, options: RequestInit): Promise<T> {
    const response = await request(url, {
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
      // Preserve Laravel's field errors for the form and keep other failures generic.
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
    list: (signal, search) => {
      const term = search?.trim()
      // Encode the literal term, including symbols in SKUs, and omit it for the default list.
      const url = term ? `${endpoint}?${new URLSearchParams({ search: term })}` : endpoint
      return send<Product[]>(url, { signal })
    },
    create: (input) => send<Product>(endpoint, { method: 'POST', body: JSON.stringify(input) }),
  }
}

export const productsApi = createProductsApi()
