import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Mail, UserPlus } from 'lucide-react'
import { toApiError } from '../../api/client'
import { createEmployee } from '../../api/users'
import Alert from '../../components/ui/Alert'
import Button from '../../components/ui/Button'
import PasswordField from '../../components/ui/PasswordField'
import TextField from '../../components/ui/TextField'
// The employee form has the same fields and rules as the Owner setup form
// (required fields, valid email, password of at least 8 characters, matching confirmation),
// so we reuse its validation instead of copying it.
import { mapServerErrors, validateSetupForm } from '../auth/validateSetupOwner'
import type { SetupFormErrors, SetupFormValues } from '../auth/validateSetupOwner'

const EMPTY_VALUES: SetupFormValues = {
  name: '',
  email: '',
  password: '',
  passwordConfirmation: '',
}

// Only the Store Owner may create employees. Laravel enforces this and answers
// 401 (not signed in) or 403 (not the Owner), so this page does not check it itself;
// it just shows a clear message when Laravel refuses.
export default function CreateEmployeePage() {
  const [values, setValues] = useState<SetupFormValues>(EMPTY_VALUES)
  const [errors, setErrors] = useState<SetupFormErrors>({})
  // A general error (network, server, 401, 403) that is not tied to one field.
  const [formError, setFormError] = useState<string | null>(null)
  // Set after a successful creation, to show the green message.
  const [created, setCreated] = useState<{ name: string; email: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Blocks a second submit immediately (a ref changes right away; state waits for a render).
  const submittingRef = useRef(false)

  // Returns a change handler for one field. It also clears that field's old error.
  function handleChange(field: keyof SetupFormValues) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value
      setValues((current) => ({ ...current, [field]: value }))
      setErrors((current) => ({ ...current, [field]: undefined }))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current) return // a submit is already running

    setFormError(null)
    setCreated(null)

    // 1. Validate in the browser first (Laravel validates again; it is the real authority).
    const clientErrors = validateSetupForm(values)
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length > 0) return

    submittingRef.current = true
    setSubmitting(true)

    try {
      // 2. Ask Laravel to create the employee.
      const employee = await createEmployee({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        password_confirmation: values.passwordConfirmation,
      })
      // 3. Success: show the message and clear the form so another employee can be added.
      setCreated({ name: employee.name, email: employee.email })
      setValues(EMPTY_VALUES)
      setErrors({})
    } catch (error) {
      const apiError = toApiError(error)
      if (apiError.kind === 'validation') {
        // Show Laravel's messages under the matching fields.
        const serverErrors = mapServerErrors(apiError.fieldErrors)
        setErrors(serverErrors)
        // If Laravel complained about a field we do not show, still tell the user.
        if (Object.keys(serverErrors).length === 0) setFormError(apiError.message)
      } else if (apiError.kind === 'unauthenticated') {
        setFormError('You must be signed in as the Store Owner to create employee accounts.')
      } else if (apiError.kind === 'forbidden') {
        setFormError('Only the Store Owner can create employee accounts.')
      } else {
        setFormError(apiError.message) // network or server error
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-linear-to-b from-blue-50 via-page to-blue-50/50 px-4 py-8">
      <div className="w-full max-w-lg">
        <div className="rounded-3xl bg-white p-6 shadow-xl shadow-blue-900/5 sm:p-8">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-100 text-primary">
              <UserPlus aria-hidden="true" className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-ink">Add Employee</h1>
              <p className="mt-1 text-sm text-ink/70">Create an account for a new employee.</p>
            </div>
          </div>

          {/* noValidate: we show our own messages instead of the browser's popups. */}
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5 border-t border-line pt-6">
            {created && (
              <Alert variant="success">
                <p className="font-semibold">Employee account created successfully</p>
                <p>
                  {created.name} ({created.email})
                </p>
              </Alert>
            )}
            {formError && <Alert variant="error">{formError}</Alert>}

            <TextField
              label="Full Name"
              icon={UserPlus}
              required
              name="name"
              autoComplete="off"
              placeholder="Enter the employee's full name"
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
              autoComplete="off"
              placeholder="Enter the employee's email address"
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
              placeholder="Enter a password"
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
              placeholder="Confirm the password"
              value={values.passwordConfirmation}
              onChange={handleChange('passwordConfirmation')}
              error={errors.passwordConfirmation}
              disabled={submitting}
            />

            <Button type="submit" icon={UserPlus} loading={submitting} fullWidth>
              Create Employee
            </Button>
          </form>
        </div>

        <p className="mt-4 text-center text-sm">
          <Link to="/dashboard" className="font-medium text-primary hover:underline">
            Back to dashboard
          </Link>
        </p>
      </div>
    </main>
  )
}