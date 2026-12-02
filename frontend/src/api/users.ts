import { api, ensureCsrfCookie } from './client'
import type { CreateEmployeePayload, User } from './types'

// Creates an employee account. Only the Store Owner is allowed (Laravel checks this).
// Returns the created user, without any password information.
export async function createEmployee(payload: CreateEmployeePayload): Promise<User> {
  // Get a fresh CSRF cookie first, otherwise Laravel rejects the POST with 419.
  await ensureCsrfCookie()
  const response = await api.post<{ message: string; data: { user: User } }>(
    '/api/users',
    payload,
  )
  return response.data.data.user
}