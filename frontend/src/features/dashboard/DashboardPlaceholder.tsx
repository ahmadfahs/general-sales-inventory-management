import { useOutletContext } from 'react-router-dom'
import type { AuthenticatedOutlet } from '../../components/layout/AuthenticatedLayout'

/** Show the user already verified by the authenticated layout. */
export default function DashboardPlaceholder() {
  const { user } = useOutletContext<AuthenticatedOutlet>()

  return (
    <section className="mx-auto max-w-md rounded-2xl bg-white p-8 text-center shadow-xl shadow-blue-900/5">
      <h1 className="text-2xl font-bold text-ink">Dashboard</h1>
      <p className="mt-1 text-sm text-muted">Temporary placeholder (SCRUM-6)</p>
      <div className="mt-6 rounded-xl bg-blue-50 p-4 text-sm text-ink">
        <p className="font-semibold">Signed in as {user.name}</p>
        <p className="text-ink/70">{user.email}</p>
        <p className="mt-2 text-ink/70">
          Store Owner: <strong>{user.is_owner ? 'Yes' : 'No'}</strong>
        </p>
      </div>
    </section>
  )
}
