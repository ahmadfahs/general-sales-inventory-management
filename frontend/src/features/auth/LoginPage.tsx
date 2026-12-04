import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { CircleAlert, LogIn, Mail } from 'lucide-react'
import { login } from '../../api/auth'
import { toApiError } from '../../api/client'
import type { User } from '../../api/types'
import Button from '../../components/ui/Button'
import PasswordField from '../../components/ui/PasswordField'
import TextField from '../../components/ui/TextField'
import StoreIllustration from './StoreIllustration'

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
    <main className="flex min-h-screen items-center justify-center bg-linear-to-b from-blue-50 via-page to-blue-50/50 px-4 py-8">
      <div className="grid w-full max-w-5xl gap-6 rounded-3xl bg-white p-4 shadow-xl shadow-blue-900/5 sm:p-6 lg:grid-cols-5">
        <section className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl bg-blue-50 px-6 py-8 text-center lg:col-span-2 lg:py-12">
          <StoreIllustration className="relative z-10 w-40 sm:w-56" />
          <h2 className="relative z-10 mt-6 text-xl font-bold text-ink">
            Welcome to Store Management
          </h2>
          <p className="relative z-10 mt-2 max-w-xs text-sm text-ink/70">
            Sign in to manage your store, sales, and inventory.
          </p>
          <svg
            viewBox="0 0 400 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-24 w-full"
          >
            <path d="M0 55 C70 15 130 90 210 50 S330 25 400 55 V100 H0Z" fill="#BFDBFE" opacity="0.5" />
            <path d="M0 75 C80 45 150 100 230 70 S340 55 400 78 V100 H0Z" fill="#93C5FD" opacity="0.35" />
          </svg>
        </section>

        <section className="flex flex-col justify-center p-1 sm:p-4 lg:col-span-3 lg:p-8">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-blue-100 text-primary sm:h-20 sm:w-20">
              <LogIn aria-hidden="true" className="h-8 w-8 sm:h-10 sm:w-10" />
            </div>
            <h1 className="text-2xl font-bold text-ink sm:text-3xl">Sign in to your account</h1>
          </div>
          <p className="mt-4 border-b border-line pb-4 text-sm text-ink/80">
            Enter your account details to continue to your store.
          </p>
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
        </section>
      </div>
    </main>
  )
}
