import { isAxiosError, isCancel } from 'axios'
import type { AxiosResponse } from 'axios'
import { classifySessionFailure } from '../api/auth.ts'
import { ensureCsrfCookie, toApiError } from '../api/client.ts'
import type { FieldErrors } from '../api/types.ts'

export interface CatalogResponse<T> {
  message: string
  data: T
}

export class CatalogApiError extends Error {
  constructor(message: string, status: number, fieldErrors: FieldErrors = {}) {
    super(message)
    this.name = 'CatalogApiError'
    this.status = status
    this.errors = fieldErrors
  }

  readonly status: number
  readonly errors: FieldErrors
}

/**
 * Prepare catalog writes for Sanctum and unwrap Laravel's data envelope.
 * The caller supplies a request made with the existing shared Axios instance.
 */
export async function catalogRequest<T>(
  send: () => Promise<AxiosResponse<CatalogResponse<T>>>,
  write = false,
): Promise<T> {
  let response: AxiosResponse<CatalogResponse<T>>
  try {
    if (write) await ensureCsrfCookie()
    response = await send()
  } catch (error) {
    if (isCancel(error)) throw error
    throw await catalogFailure(error)
  }

  const body = response.data
  if (!body || typeof body !== 'object' || !('data' in body)) {
    throw new CatalogApiError('The server returned an unexpected catalog response.', response.status)
  }
  return body.data
}

/** A 419 alone cannot tell us whether the session is gone or just the CSRF token is stale. */
async function catalogFailure(error: unknown): Promise<CatalogApiError> {
  const status = isAxiosError(error) ? error.response?.status ?? 0 : 0
  if (status === 419) {
    const failure = await classifySessionFailure(error)
    if (failure === 'expired') {
      return new CatalogApiError('Your session expired. Sign in again to continue.', 401)
    }
    if (failure === 'csrf') {
      // Keep a valid session and let the user explicitly retry. Never replay the write.
      return new CatalogApiError('The security token could not be verified. Try saving again.', 419)
    }
    return new CatalogApiError('Could not verify your session. Reload before trying again.', 419)
  }

  const failure = toApiError(error)
  return new CatalogApiError(failure.message, status, failure.fieldErrors)
}
