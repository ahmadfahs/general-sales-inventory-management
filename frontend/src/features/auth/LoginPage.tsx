import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { CircleAlert, LogIn, Mail } from 'lucide-react'
import { login } from '../../api/auth'
import { toApiError } from '../../api/client'
import type { User } from '../../api/types'
import Button from '../../components/ui/Button'
import PasswordField from '../../components/ui/PasswordField'
import TextField from '../../components/ui/TextField'
import AuthPageLayout from './AuthPageLayout'

interface LoginPageProps {
  onSuccess: (user: User) => void
  sessionExpired?: boolean
}

interface LoginFormValues {
  email: string
  password: string
}

type LoginFormErrors = Partial<Record<keyof LoginFormValues, string>>

const EMPTY_VALUES: LoginFormValues = { email: '', password: '' }
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function LoginPage({ onSuccess, sessionExpired = false }: LoginPageProps) {
  const [values, setValues] = useState<LoginFormValues>(EMPTY_VALUES)
  const [errors, setErrors] = useState<LoginFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)

  function handleChange(field: keyof LoginFormValues) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value
      setValues((current) => ({ ...current, [field]: value }))
      setErrors((current) => ({ ...current, [field]: undefined }))
      setFormError(null)
    }
  }

  function validateForm(): LoginFormErrors {
    const validationErrors: LoginFormErrors = {}
    const email = values.email.trim()

    if (!email) {
      validationErrors.email = 'Email address is required.'
    } else if (!EMAIL_PATTERN.test(email)) {
      validationErrors.email = 'Enter a valid email address.'
    }

    if (!values.password) validationErrors.password = 'Password is required.'
    return validationErrors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current) return

    setFormError(null)
    const validationErrors = validateForm()
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) return

    submittingRef.current = true
    setSubmitting(true)

    let user: User
    try {
      user = await login({ email: values.email.trim(), password: values.password })
    } catch (error) {
      const apiError = toApiError(error)

      if (apiError.kind === 'unauthenticated') {
        setFormError('The email address or password is incorrect.')
      } else if (apiError.kind === 'forbidden') {
        setFormError(
          apiError.message === 'This action is not allowed.'
            ? 'This account is disabled. Please contact your administrator.'
            : apiError.message,
        )
      } else if (apiError.kind === 'validation') {
        const serverErrors: LoginFormErrors = {}
        const emailMessages = apiError.fieldErrors.email
        const passwordMessages = apiError.fieldErrors.password
        if (emailMessages?.length) serverErrors.email = emailMessages[0]
        if (passwordMessages?.length) serverErrors.password = passwordMessages[0]
        setErrors(serverErrors)
        if (Object.keys(serverErrors).length === 0) setFormError(apiError.message)
      } else {
        // Includes network failures and unexpected server errors.
        setFormError(apiError.message)
      }

      return
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }

    onSuccess(user)
  }

  return (
    <AuthPageLayout
      icon={LogIn}
      title="Sign in to your account"
      description="Enter your account details to continue to your store."
    >
          {sessionExpired && <p role="alert" className="mt-4 text-sm text-danger">Your session expired. Sign in again to continue.</p>}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger"
              >
                <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <TextField
              label="Email Address"
              icon={Mail}
              required
              name="email"
              type="email"
              autoComplete="username"
              placeholder="Enter your email address"
              value={values.email}
              onChange={handleChange('email')}
              error={errors.email}
              disabled={submitting}
            />
            <PasswordField
              label="Password"
              required
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={values.password}
              onChange={handleChange('password')}
              error={errors.password}
              disabled={submitting}
            />

            <Button type="submit" icon={LogIn} loading={submitting} fullWidth>
              Sign In
            </Button>
          </form>
    </AuthPageLayout>
  )
}
