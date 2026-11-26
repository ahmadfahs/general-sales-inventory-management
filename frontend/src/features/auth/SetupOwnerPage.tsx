import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { CircleAlert, Mail, ShieldCheck, UserPlus } from 'lucide-react'
import { getCurrentUser, setupOwner } from '../../api/auth'
import { toApiError } from '../../api/client'
import type { User } from '../../api/types'
import Button from '../../components/ui/Button'
import PasswordField from '../../components/ui/PasswordField'
import TextField from '../../components/ui/TextField'
import StoreIllustration from './StoreIllustration'
import { mapServerErrors, validateSetupForm } from './validateSetupOwner'
import type { SetupFormErrors, SetupFormValues } from './validateSetupOwner'

interface SetupOwnerPageProps {
  // Called after the Owner is created AND Laravel confirmed the session.
  // The router decides where to go next (the Dashboard).
  onSuccess: (user: User) => void
}

const EMPTY_VALUES: SetupFormValues = {
  name: '',
  email: '',
  password: '',
  passwordConfirmation: '',
}

export default function SetupOwnerPage({ onSuccess }: SetupOwnerPageProps) {
  const [values, setValues] = useState<SetupFormValues>(EMPTY_VALUES)
  const [errors, setErrors] = useState<SetupFormErrors>({})
  // A general message for network/server problems (not tied to one field).
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // True when Laravel says an Owner already exists (HTTP 403).
  const [alreadySetup, setAlreadySetup] = useState(false)

  // Blocks a second submit immediately. A ref changes right away,
  // while state only updates after the next render.
  const submittingRef = useRef(false)

  // Returns a change handler for one field. It also clears that field's old error.
  function handleChange(field: keyof SetupFormValues) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value
      setValues((current) => ({ ...current, [field]: value }))
      setErrors((current) => ({ ...current, [field]: undefined }))
    }
  }

  function finishSubmitting() {
    submittingRef.current = false
    setSubmitting(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current) return // a submit is already running

    setFormError(null)

    // 1. Validate in the browser first.
    const clientErrors = validateSetupForm(values)
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length > 0) return

    submittingRef.current = true
    setSubmitting(true)

    // 2. Create the Owner. This also logs the Owner in on the server.
    try {
      await setupOwner({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        password_confirmation: values.passwordConfirmation,
      })
    } catch (error) {
      const apiError = toApiError(error)
      if (apiError.kind === 'forbidden') {
        // Setup was already done by someone else.
        setAlreadySetup(true)
      } else if (apiError.kind === 'validation') {
        const serverErrors = mapServerErrors(apiError.fieldErrors)
        setErrors(serverErrors)
        // If Laravel complained about a field we do not show, still tell the user.
        if (Object.keys(serverErrors).length === 0) setFormError(apiError.message)
      } else {
        setFormError(apiError.message) // network or server error
      }
      finishSubmitting()
      return
    }

    // 3. Do not trust the 201 alone: ask Laravel who is logged in.
    try {
      const sessionUser = await getCurrentUser()
      onSuccess(sessionUser)
    } catch {
      setFormError(
        'The Store Owner account was created, but we could not confirm your sign-in. Please reload the page.',
      )
      finishSubmitting()
    }
  }

  return (
    // Light-blue page background, card centered on screen.
    <main className="flex min-h-screen items-center justify-center bg-linear-to-b from-blue-50 via-page to-blue-50/50 px-4 py-8">
      <div className="grid w-full max-w-5xl gap-6 rounded-3xl bg-white p-4 shadow-xl shadow-blue-900/5 sm:p-6 lg:grid-cols-5">
        {/* LEFT: welcome panel */}
        <section className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl bg-blue-50 px-6 py-8 text-center lg:col-span-2 lg:py-12">
          <StoreIllustration className="relative z-10 w-40 sm:w-56" />
          <h2 className="relative z-10 mt-6 text-xl font-bold text-ink">Welcome to Store Management</h2>
          <p className="relative z-10 mt-2 max-w-xs text-sm text-ink/70">
            Create your store owner account to start managing your business.
          </p>
          {/* Subtle decorative waves at the bottom */}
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

        {/* RIGHT: the form, or a notice if setup is already done */}
        <section className="flex flex-col justify-center p-1 sm:p-4 lg:col-span-3 lg:p-8">
          {alreadySetup ? (
            <AlreadySetupNotice />
          ) : (
            <>
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-blue-100 text-primary sm:h-20 sm:w-20">
                  <UserPlus aria-hidden="true" className="h-8 w-8 sm:h-10 sm:w-10" />
                </div>
                <h1 className="text-2xl font-bold text-ink sm:text-3xl">Create Store Owner Account</h1>
              </div>
              <p className="mt-4 border-b border-line pb-4 text-sm text-ink/80">
                Fill in the information below to create the first store owner account.
              </p>

              {/* noValidate: we show our own messages instead of the browser's popups. */}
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
                  label="Full Name"
                  icon={UserPlus}
                  required
                  name="name"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={values.name}
                  onChange={handleChange('name')}
                  error={errors.name}
                  disabled={submitting}
                />
                <TextField
                  label="Email Address"
                  icon={Mail}
                  required
                  name="email"
                  type="email"
                  autoComplete="email"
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
                  autoComplete="new-password"
                  placeholder="Enter your password"
                  value={values.password}
                  onChange={handleChange('password')}
                  error={errors.password}
                  disabled={submitting}
                />
                <PasswordField
                  label="Confirm Password"
                  required
                  name="password_confirmation"
                  autoComplete="new-password"
                  placeholder="Confirm your password"
                  value={values.passwordConfirmation}
                  onChange={handleChange('passwordConfirmation')}
                  error={errors.passwordConfirmation}
                  disabled={submitting}
                />

                <Button type="submit" icon={UserPlus} loading={submitting} fullWidth>
                  Create Store Owner
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  )
}

// Shown instead of the form when Laravel answers 403 (an Owner already exists).
function AlreadySetupNotice() {
  return (
    <div role="alert" className="text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 text-primary">
        <ShieldCheck aria-hidden="true" className="h-8 w-8" />
      </div>
      <h1 className="mt-4 text-2xl font-bold text-ink">Setup already completed</h1>
      <p className="mx-auto mt-2 max-w-sm text-sm text-ink/70">
        A Store Owner account already exists for this store. Initial setup can only be done once.
      </p>
    </div>
  )
}