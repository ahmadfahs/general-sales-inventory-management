import { isAxiosError } from 'axios'
import { api, ensureCsrfCookie, toApiError } from './client.ts'
import type { SetupOwnerPayload, User } from './types'

export interface LoginPayload {
  email: string
  password: string
}

// Logs in through Laravel's Sanctum session and returns the authenticated user.
export async function login(payload: LoginPayload): Promise<User> {
  await ensureCsrfCookie()
  const response = await api.post<{ message: string; data: { user: User } }>(
    '/api/login',
    payload,
  )
  return response.data.data.user
}

// Logs out the current Laravel session.
export async function logout(): Promise<void> {
  await api.post('/api/logout')
}

// Creates the first Store Owner. Laravel also logs the Owner in (session cookie).
export async function setupOwner(payload: SetupOwnerPayload): Promise<User> {
  // Get the CSRF cookie first, otherwise Laravel rejects the POST with 419.
  await ensureCsrfCookie()
  const response = await api.post<{ message: string; data: { user: User } }>(
    '/api/setup/owner',
    payload,
  )
  return response.data.data.user
}

// Asks Laravel who is logged in right now.
// Used to PROVE the browser session works. Fails with 401 if not logged in.
export async function getCurrentUser(): Promise<User> {
  const response = await api.get<User>('/api/user')
  return response.data
}

/** For a rejected write, check whether a 419 came from a lost session or a stale CSRF token. */
export async function classifySessionFailure(error: unknown): Promise<'expired' | 'csrf' | 'unknown' | null> {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 401) return 'expired'
  if (status !== 419) return null

  try {
    await getCurrentUser()
    return 'csrf'
  } catch (sessionError) {
    return toApiError(sessionError).kind === 'unauthenticated' ? 'expired' : 'unknown'
  }
}
