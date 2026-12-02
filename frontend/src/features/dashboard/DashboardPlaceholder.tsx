import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { getCurrentUser, logout } from '../../api/auth'
import { toApiError } from '../../api/client'
import type { User } from '../../api/types'

// What the page is doing right now.
type Status =
  | { state: 'loading' }
  | { state: 'ready'; user: User }
  | { state: 'unauthenticated' }
  | { state: 'error'; message: string }

// TEMPORARY page for SCRUM-6. The real Dashboard & Reports page replaces it later.
// It has no sidebar or header on purpose (the real layout is a separate task).
export default function DashboardPlaceholder() {
  const [status, setStatus] = useState<Status>({ state: 'loading' })
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)

  useEffect(() => {
    // Protects against updating state after the page has closed
    // (React StrictMode also runs effects twice in development).
    let cancelled = false

    // Ask Laravel who is logged in, using the session cookie.
    getCurrentUser()
      .then((user) => {
        if (!cancelled) setStatus({ state: 'ready', user })
      })
      .catch((error) => {
        if (cancelled) return
        const apiError = toApiError(error)
        if (apiError.kind === 'unauthenticated') {
          setStatus({ state: 'unauthenticated' })
        } else {
          setStatus({ state: 'error', message: apiError.message })
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  async function handleLogout() {
    if (signingOut) return

    setSigningOut(true)
    setLogoutError(null)

    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      const apiError = toApiError(error)

      if (apiError.kind === 'unauthenticated') {
        navigate('/login', { replace: true })
        return
      }

      setLogoutError(apiError.message)
    } finally {
      setSigningOut(false)
    }
  }

  // Send users to login when their session is missing or expired.
  if (status.state === 'unauthenticated') {
    return <Navigate to="/login" replace />
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-xl shadow-blue-900/5">
        <h1 className="text-2xl font-bold text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">Temporary placeholder (SCRUM-6)</p>

        {status.state === 'loading' && (
          <p className="mt-6 text-sm text-muted" role="status">
            Checking your session...
          </p>
        )}

        {status.state === 'error' && (
          <p className="mt-6 text-sm text-danger" role="alert">
            {status.message}
          </p>
        )}

        {status.state === 'ready' && (
          <div className="mt-6 rounded-xl bg-blue-50 p-4 text-sm text-ink">
            <p className="font-semibold">Signed in as {status.user.name}</p>
            <p className="text-ink/70">{status.user.email}</p>
            <p className="mt-2 text-ink/70">
              Store Owner: <strong>{status.user.is_owner ? 'Yes' : 'No'}</strong>
            </p>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="mt-4 rounded-lg bg-primary px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {signingOut ? 'Signing out...' : 'Sign out'}
            </button>

            {logoutError && (
              <p className="mt-3 text-danger" role="alert">
                {logoutError}
              </p>
            )}
            <Link to="/inventory/stock-in" className="mt-4 inline-flex rounded-xl bg-primary px-5 py-3 font-semibold text-white hover:bg-blue-700">
              Receive stock
            </Link>
            <Link to="/inventory/movements" className="mt-3 block font-semibold text-primary underline underline-offset-4">
              Inventory history
            </Link>
          </div>
        )}
      </div>
    </main>
  )
}
