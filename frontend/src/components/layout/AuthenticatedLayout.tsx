import { useCallback, useEffect, useState } from 'react'
import { Navigate, NavLink, Outlet } from 'react-router-dom'
import { classifySessionFailure, getCurrentUser, logout } from '../../api/auth'
import { ensureCsrfCookie, toApiError } from '../../api/client'
import type { User } from '../../api/types'

export interface AuthenticatedOutlet {
  user: User
  expire: () => void
}

type Session =
  | { status: 'loading' }
  | { status: 'guest'; expired: boolean }
  | { status: 'error'; message: string }
  | { status: 'ready'; user: User }

const links = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/categories', label: 'Categories' },
  { to: '/products', label: 'Products' },
  { to: '/pos', label: 'POS' },
  { to: '/sales/history', label: 'Sales history' },
  { to: '/inventory/stock-in', label: 'Receive stock' },
  { to: '/inventory/stock-out', label: 'Remove stock' },
  { to: '/inventory/movements', label: 'Inventory history' },
]

/** Check the server session before rendering a child route and keep navigation shared across it. */
export default function AuthenticatedLayout() {
  const [session, setSession] = useState<Session>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const expire = useCallback(() => setSession({ status: 'guest', expired: true }), [])

  useEffect(() => {
    let active = true
    getCurrentUser().then((user) => {
      if (active) setSession({ status: 'ready', user })
    }).catch((error: unknown) => {
      if (!active) return
      const failure = toApiError(error)
      setSession(failure.kind === 'unauthenticated'
        ? { status: 'guest', expired: false }
        : { status: 'error', message: failure.message })
    })
    return () => { active = false }
  }, [attempt])

  async function signOut() {
    if (signingOut) return
    setSigningOut(true)
    setLogoutError('')
    try {
      await ensureCsrfCookie()
      await logout()
      setSession({ status: 'guest', expired: false })
    } catch (error) {
      const failure = await classifySessionFailure(error)
      if (failure === 'expired') expire()
      else if (failure === 'csrf') setLogoutError('The security token could not be verified. Try signing out again.')
      else if (failure === 'unknown') setLogoutError('Could not verify your session. Reload before trying again.')
      else setLogoutError(toApiError(error).message)
    } finally {
      setSigningOut(false)
    }
  }

  if (session.status === 'guest') {
    return <Navigate to="/login" replace state={session.expired ? { sessionExpired: true } : null} />
  }
  if (session.status === 'loading') {
    return <main className="p-6"><p role="status">Checking your session…</p></main>
  }
  if (session.status === 'error') {
    return (
      <main className="space-y-3 p-6">
        <p role="alert">{session.message}</p>
        <button type="button" className="font-semibold text-primary underline" onClick={() => {
          setSession({ status: 'loading' })
          setAttempt((current) => current + 1)
        }}>Retry session check</button>
      </main>
    )
  }

  const navigation = session.user.is_owner ? [...links, { to: '/employees/new', label: 'Add employee' }] : links

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-2">
            {navigation.map(({ to, label }) => (
              <NavLink key={to} to={to} className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-semibold ${isActive ? 'bg-blue-50 text-primary' : 'hover:bg-page'}`
              }>{label}</NavLink>
            ))}
          </nav>
          <button type="button" disabled={signingOut} onClick={signOut}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white disabled:opacity-50">
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
          {logoutError && <p role="alert" className="w-full text-sm text-danger">{logoutError}</p>}
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet context={{ user: session.user, expire } satisfies AuthenticatedOutlet} />
      </main>
    </div>
  )
}
