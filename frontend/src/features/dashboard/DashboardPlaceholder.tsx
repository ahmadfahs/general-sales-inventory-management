import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { getCurrentUser } from '../../api/auth'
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

  // Not logged in: go back to setup. SCRUM-15 will send people to Login instead.
  if (status.state === 'unauthenticated') {
    return <Navigate to="/setup" replace />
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
          </div>
        )}
      </div>
    </main>
  )
}