import { api, ensureCsrfCookie } from './client'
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
