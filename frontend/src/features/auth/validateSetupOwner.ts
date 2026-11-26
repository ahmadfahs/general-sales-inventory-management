import type { FieldErrors } from '../../api/types'

// The form fields. The names are camelCase here;
// Laravel's names (password_confirmation) are mapped below.
export interface SetupFormValues {
  name: string
  email: string
  password: string
  passwordConfirmation: string
}

// One error message per field (or none).
export type SetupFormErrors = Partial<Record<keyof SetupFormValues, string>>

// Must match Laravel's rule in SetupOwnerRequest: 'min:8'.
const PASSWORD_MIN_LENGTH = 8

// A simple email shape check: text@text.text. Laravel does the strict check.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Checks the form in the browser, so the user gets instant feedback.
// Laravel still validates everything again, because the server is the real authority.
export function validateSetupForm(values: SetupFormValues): SetupFormErrors {
  const errors: SetupFormErrors = {}
  const name = values.name.trim()
  const email = values.email.trim()

  if (!name) {
    errors.name = 'Full name is required.'
  } else if (name.length > 255) {
    errors.name = 'Full name must not be longer than 255 characters.'
  }

  if (!email) {
    errors.email = 'Email address is required.'
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.'
  } else if (email.length > 255) {
    errors.email = 'Email address must not be longer than 255 characters.'
  }

  if (!values.password) {
    errors.password = 'Password is required.'
  } else if (values.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`
  }

  if (!values.passwordConfirmation) {
    errors.passwordConfirmation = 'Please confirm your password.'
  } else if (values.password !== values.passwordConfirmation) {
    errors.passwordConfirmation = 'Passwords do not match.'
  }

  return errors
}

// Laravel field names -> our form field names.
const SERVER_FIELD_MAP: Record<string, keyof SetupFormValues> = {
  name: 'name',
  email: 'email',
  password: 'password',
  password_confirmation: 'passwordConfirmation',
}

// Converts Laravel's validation errors (a list per field) into one message per field.
// Note: Laravel reports "confirmation does not match" under the "password" field.
export function mapServerErrors(fieldErrors: FieldErrors): SetupFormErrors {
  const errors: SetupFormErrors = {}
  for (const [serverField, messages] of Object.entries(fieldErrors)) {
    const formField = SERVER_FIELD_MAP[serverField]
    if (formField && messages.length > 0) {
      errors[formField] = messages[0]
    }
  }
  return errors
}