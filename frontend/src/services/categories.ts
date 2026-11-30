export interface Category {
  id: number
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

interface ApiResponse<T> {
  message: string
  data: T
}

export class CategoryApiError extends Error {
  status: number
  errors: Record<string, string[]>

  constructor(message: string, status: number, errors: Record<string, string[]> = {}) {
    super(message)
    this.name = 'CategoryApiError'
    this.status = status
    this.errors = errors
  }
}

export interface CategoriesApi {
  list: (signal?: AbortSignal) => Promise<Category[]>
  create: (name: string) => Promise<Category>
  update: (id: number, name: string) => Promise<Category>
}

// The shared shell can inject its fetch-compatible client for CSRF/session handling.
// No authentication setup or login flow belongs to this feature.
export function createCategoriesApi(
  request: typeof fetch = fetch,
  baseUrl = '/api',
): CategoriesApi {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/categories`

  async function send<T>(url: string, options: RequestInit = {}): Promise<T> {
    let response: Response
    try {
      response = await request(url, {
        ...options,
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        },
      })
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') throw error
      throw new CategoryApiError('Could not reach the server. Check your connection and try again.', 0)
    }

    const body = await response.json().catch(() => null)
    if (!response.ok) {
      const message = response.status === 401
        ? 'Please sign in to manage categories.'
        : response.status === 419
          ? 'Your session has expired. Please sign in again.'
          : response.status >= 500
            ? 'The server could not save or load categories. Please try again.'
            : body?.message || 'The category request failed. Please try again.'

      throw new CategoryApiError(message, response.status, body?.errors ?? {})
    }

    if (!body || typeof body !== 'object' || !('data' in body)) {
      throw new CategoryApiError('The server returned an unexpected response.', response.status)
    }

    return (body as ApiResponse<T>).data
  }

  return {
    list: (signal) => send<Category[]>(endpoint, { signal }),
    create: (name) => send<Category>(endpoint, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
    update: (id, name) => send<Category>(`${endpoint}/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name }),
    }),
  }
}

export const categoriesApi = createCategoriesApi()
