import axios, { isAxiosError } from 'axios'
import type { ApiError, FieldErrors } from './types'

// One shared axios instance for the whole app.
// No baseURL: requests go to the same address as the page (localhost:5173),
// and the Vite proxy forwards /api and /sanctum to Laravel.
export const api = axios.create({
  // Send the session cookie with every request (needed for Sanctum login).
  withCredentials: true,
  // Copy the XSRF-TOKEN cookie into the X-XSRF-TOKEN header on write requests.
  withXSRFToken: true,
  headers: {
    // Ask Laravel for JSON, so errors come back as JSON instead of an HTML page.
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
})

// Asks Laravel to set the XSRF-TOKEN cookie.
// Must run before the first POST/PUT/PATCH/DELETE.
export async function ensureCsrfCookie(): Promise<void> {
  await api.get('/sanctum/csrf-cookie')
}

// The part of a Laravel error response we read.
interface LaravelErrorBody {
  message?: string
  errors?: FieldErrors
}

// Converts any thrown error into our ApiError shape.
export function toApiError(error: unknown): ApiError {
  // Not an HTTP error at all (a bug in our code, for example).
  if (!isAxiosError(error)) {
    return { kind: 'server', message: 'Something went wrong. Please try again.', fieldErrors: {} }
  }

  // No response means the request never reached Laravel (server off, network down).
  if (!error.response) {
    return {
      kind: 'network',
      message: 'Cannot reach the server. Check your connection and try again.',
      fieldErrors: {},
    }
  }

  const status = error.response.status
  const body = (error.response.data ?? {}) as LaravelErrorBody

  // 422: Laravel rejected the input. "errors" lists the problem per field.
  if (status === 422) {
    return {
      kind: 'validation',
      message: body.message ?? 'Please correct the highlighted fields.',
      fieldErrors: body.errors ?? {},
    }
  }

  // 409: the request is valid, but conflicts with current application data.
  if (status === 409) {
    return {
      kind: 'conflict',
      message: body.message ?? 'This action conflicts with the current data.',
      fieldErrors: {},
    }
  }

  // 401: nobody is logged in (no valid session cookie).
  if (status === 401) {
    return { kind: 'unauthenticated', message: 'You are not signed in.', fieldErrors: {} }
  }

  // 403: for setup, this means an Owner already exists.
  if (status === 403) {
    return { kind: 'forbidden', message: body.message ?? 'This action is not allowed.', fieldErrors: {} }
  }

  // 419: the CSRF token or session expired.
  if (status === 419) {
    return {
      kind: 'server',
      message: 'Your session expired. Please reload the page and try again.',
      fieldErrors: {},
    }
  }

  // 429: too many login requests within the allowed time window.
  if (status === 429) {
    return {
      kind: 'rate_limited',
      message: 'Too many sign-in attempts. Please wait a minute and try again.',
      fieldErrors: {},
    }
  }

  // Anything else (500, ...). We do not show raw server details to the user.
  return { kind: 'server', message: 'Server error. Please try again later.', fieldErrors: {} }
}
