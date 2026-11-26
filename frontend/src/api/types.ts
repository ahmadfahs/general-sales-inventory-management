// The user object returned by Laravel (from POST /api/setup/owner and GET /api/user).
// Laravel sends more fields (timestamps, etc.); we only type what the app uses.
export interface User {
  id: number
  name: string
  email: string
  is_owner: boolean
  is_active: boolean
}

// What we send to POST /api/setup/owner. The names match Laravel's validation rules.
export interface SetupOwnerPayload {
  name: string
  email: string
  password: string
  password_confirmation: string
}

// Laravel validation errors: field name -> list of messages, e.g. { email: ["..."] }.
export type FieldErrors = Record<string, string[]>

// The kinds of failure the UI needs to tell apart.
export type ApiErrorKind = 'validation' | 'forbidden' | 'unauthenticated' | 'network' | 'server'

// One clean error shape, so pages never have to read raw axios errors.
export interface ApiError {
  kind: ApiErrorKind
  message: string
  fieldErrors: FieldErrors
}

// What we send to POST /api/users to create an employee.
// There is no role field: the PRD and TDD have no roles in the MVP.
export interface CreateEmployeePayload {
  name: string
  email: string
  password: string
  password_confirmation: string
}