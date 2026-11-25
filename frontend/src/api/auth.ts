import { api, ensureCsrfCookie } from './client'
import type { SetupOwnerPayload, User } from './types'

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