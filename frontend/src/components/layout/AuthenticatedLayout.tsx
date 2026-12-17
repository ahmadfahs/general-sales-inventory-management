import { useCallback, useEffect, useState } from 'react'
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Boxes,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  LayoutDashboard,
  LogOut,
  Package,
  PackageMinus,
  PackagePlus,
  ShoppingCart,
  Tags,
  UsersRound,
} from 'lucide-react'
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
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/categories', label: 'Categories', icon: Tags },
]

const secondaryLinks = [
  { to: '/pos', label: 'POS', icon: ShoppingCart },
  { to: '/sales/history', label: 'Sales history', icon: CircleDollarSign },
]

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'U'
}

/** Check the server session before rendering a child route and keep navigation shared across it. */
export default function AuthenticatedLayout() {
  const location = useLocation()
  const [inventoryMenu, setInventoryMenu] = useState(() => ({
    pathname: location.pathname,
    open: location.pathname.startsWith('/inventory/'),
  }))
  const inventoryOpen = inventoryMenu.pathname === location.pathname
    ? inventoryMenu.open
    : location.pathname.startsWith('/inventory/')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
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

  const inventoryActive = location.pathname.startsWith('/inventory/')
  const ownerNavigation = session.user.is_owner

  return (
    <div className="min-h-screen bg-page text-ink md:flex">
      <aside className={'relative flex w-full shrink-0 flex-col border-b border-line bg-white transition-[width] duration-200 md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r ' + (sidebarCollapsed ? 'md:w-20' : 'md:w-64')}>
        <div className={'flex h-[72px] shrink-0 items-center justify-between border-b border-line ' + (sidebarCollapsed ? 'px-2' : 'px-5')}>
          {sidebarCollapsed ? (
            <button type="button" onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar" title="Expand sidebar" aria-expanded="false"
              className="group relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <Boxes aria-hidden="true" className="h-6 w-6 transition-opacity group-hover:opacity-35" />
              <ChevronRight aria-hidden="true" className="absolute inset-0 m-auto h-5 w-5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
            </button>
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
                  <Boxes aria-hidden="true" className="h-6 w-6" />
                </div>
                <div className="text-sm font-bold leading-tight text-ink">Store<br />Management</div>
              </div>
              <button type="button" onClick={() => setSidebarCollapsed(true)}
                aria-label="Collapse sidebar" title="Collapse sidebar"
                aria-expanded="true"
                className="shrink-0 -mr-2 -mt-2 rounded-lg p-1 text-muted hover:bg-page hover:text-ink">
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <nav aria-label="Main navigation" className={'flex gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col md:overflow-x-hidden md:overflow-y-auto ' + (sidebarCollapsed ? 'md:px-2' : '')}>
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} aria-label={label} title={sidebarCollapsed ? label : undefined} className={({ isActive }) =>
              'flex shrink-0 items-center rounded-lg py-2.5 text-sm font-semibold transition-colors ' +
              (sidebarCollapsed ? 'justify-center px-3 md:px-0 md:py-3' : 'gap-3 px-3') + ' ' +
              (isActive ? 'bg-blue-50 text-primary' : 'text-ink/80 hover:bg-page hover:text-ink')
            }>
              <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
              {!sidebarCollapsed && <span>{label}</span>}
            </NavLink>
          ))}

          <div className="shrink-0">
            {sidebarCollapsed ? (
              <div className="flex gap-1 md:flex-col">
                {[
                  { to: '/inventory/stock-in', label: 'Receive stock', icon: PackagePlus },
                  { to: '/inventory/stock-out', label: 'Remove stock', icon: PackageMinus },
                  { to: '/inventory/movements', label: 'Inventory history', icon: Boxes },
                ].map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} aria-label={label} title={label} className={({ isActive }) =>
                    'flex shrink-0 items-center justify-center rounded-lg px-3 py-2.5 md:px-0 md:py-3 ' +
                    (isActive ? 'bg-blue-50 text-primary' : 'text-ink/80 hover:bg-page hover:text-ink')
                  }><Icon aria-hidden="true" className="h-[18px] w-[18px]" /></NavLink>
                ))}
              </div>
            ) : (
              <>
                <div className="flex items-center">
                  <NavLink to="/inventory/movements" className={() =>
                    'flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ' +
                    (inventoryActive ? 'bg-blue-50 text-primary' : 'text-ink/80 hover:bg-page hover:text-ink')
                  }>
                    <ChartNoAxesCombined aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                    <span>Inventory</span>
                  </NavLink>
                  <button type="button" aria-label={inventoryOpen ? 'Collapse Inventory menu' : 'Expand Inventory menu'}
                    aria-expanded={inventoryOpen} aria-controls="inventory-navigation"
                    onClick={() => setInventoryMenu({ pathname: location.pathname, open: !inventoryOpen })}
                    className="rounded-lg p-2 text-muted hover:bg-page hover:text-ink">
                    <ChevronDown aria-hidden="true" className={'h-4 w-4 transition-transform ' + (inventoryOpen ? 'rotate-180' : '')} />
                  </button>
                </div>
                {inventoryOpen && <div id="inventory-navigation" className="ml-8 mt-1 flex gap-1 md:flex-col">
                  <NavLink to="/inventory/stock-in" className={({ isActive }) =>
                    'rounded-lg px-3 py-2 text-xs font-medium ' + (isActive ? 'text-primary' : 'text-muted hover:text-ink')
                  }><PackagePlus aria-hidden="true" className="mr-2 inline h-4 w-4" />Receive stock</NavLink>
                  <NavLink to="/inventory/stock-out" className={({ isActive }) =>
                    'rounded-lg px-3 py-2 text-xs font-medium ' + (isActive ? 'text-primary' : 'text-muted hover:text-ink')
                  }><PackageMinus aria-hidden="true" className="mr-2 inline h-4 w-4" />Remove stock</NavLink>
                  <NavLink to="/inventory/movements" className={({ isActive }) =>
                    'rounded-lg px-3 py-2 text-xs font-medium ' + (isActive ? 'text-primary' : 'text-muted hover:text-ink')
                  }><Boxes aria-hidden="true" className="mr-2 inline h-4 w-4" />Inventory history</NavLink>
                </div>}
              </>
            )}
          </div>

          {secondaryLinks.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} aria-label={label} title={sidebarCollapsed ? label : undefined} className={({ isActive }) =>
              'flex shrink-0 items-center rounded-lg py-2.5 text-sm font-semibold transition-colors ' +
              (sidebarCollapsed ? 'justify-center px-3 md:px-0 md:py-3' : 'gap-3 px-3') + ' ' +
              (isActive ? 'bg-blue-50 text-primary' : 'text-ink/80 hover:bg-page hover:text-ink')
            }>
              <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
              {!sidebarCollapsed && <span>{label}</span>}
            </NavLink>
          ))}
          {ownerNavigation && (
            <NavLink to="/employees/new" aria-label="Employees" title={sidebarCollapsed ? 'Employees' : undefined} className={({ isActive }) =>
              'flex shrink-0 items-center rounded-lg py-2.5 text-sm font-semibold transition-colors ' +
              (sidebarCollapsed ? 'justify-center px-3 md:px-0 md:py-3' : 'gap-3 px-3') + ' ' +
              (isActive ? 'bg-blue-50 text-primary' : 'text-ink/80 hover:bg-page hover:text-ink')
            }>
              <UsersRound aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
              {!sidebarCollapsed && <span>Employees</span>}
            </NavLink>
          )}
        </nav>

        <div className={'flex shrink-0 flex-wrap items-center gap-3 border-t border-line py-4 ' + (sidebarCollapsed ? 'justify-center px-2 md:flex-col md:px-1' : 'px-4')}>
          <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-primary">
            {initials(session.user.name)}
          </div>
          {!sidebarCollapsed && <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{session.user.name}</p>
            <p className="text-xs text-muted">{session.user.is_owner ? 'Store Owner' : 'Employee'}</p>
          </div>}
          <button type="button" disabled={signingOut} onClick={signOut} aria-label="Sign out" title={signingOut ? 'Signing out' : 'Sign out'}
            className="rounded-lg p-2 text-muted hover:bg-page hover:text-ink disabled:opacity-50">
            <LogOut aria-hidden="true" className="h-5 w-5" />
          </button>
          {logoutError && <p role="alert" className="basis-full text-sm text-danger">{logoutError}</p>}
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <Outlet context={{ user: session.user, expire } satisfies AuthenticatedOutlet} />
      </main>
    </div>
  )
}
