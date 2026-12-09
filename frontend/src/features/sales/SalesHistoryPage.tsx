import { useEffect, useState } from 'react'
import { Link, Navigate, useOutletContext } from 'react-router-dom'
import Button from '../../components/ui/Button.tsx'
import type { AuthenticatedOutlet } from '../../components/layout/AuthenticatedLayout.tsx'
import { SalesHistoryApiError, salesHistoryApi } from '../../services/sales.ts'
import type { SalesHistoryApi, SaleHistoryPage } from '../../services/sales.ts'

interface Request { page: number; refresh: number }
type Result =
  | { request: Request; status: 'ready'; page: SaleHistoryPage }
  | { request: Request; status: 'error'; message: string }
  | { request: Request; status: 'unauthenticated' }

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleString()
}

function formatAmount(value: string) {
  const amount = Number(value)
  return Number.isFinite(amount) ? amount.toFixed(2) : value
}

export default function SalesHistoryPage({ apiClient = salesHistoryApi }: { apiClient?: SalesHistoryApi }) {
  const { expire } = useOutletContext<AuthenticatedOutlet>()
  const [request, setRequest] = useState<Request>({ page: 1, refresh: 0 })
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    apiClient.list(request.page, controller.signal).then((page) => {
      if (!controller.signal.aborted) setResult({ request, status: 'ready', page })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      if (error instanceof SalesHistoryApiError && error.kind === 'unauthenticated') {
        expire()
        setResult({ request, status: 'unauthenticated' })
      } else {
        setResult({
          request,
          status: 'error',
          message: error instanceof Error ? error.message : 'Could not load sales history.',
        })
      }
    })
    return () => controller.abort()
  }, [apiClient, expire, request])

  const current = result?.request === request ? result : null
  if (current?.status === 'unauthenticated') return <Navigate to="/login" replace state={{ sessionExpired: true }} />
  const page = current?.status === 'ready' ? current.page : null

  return (
    <section>
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-primary">Sales</p>
          <h1 className="text-3xl font-bold text-ink">Sales history</h1>
          <p className="mt-2 text-muted">Review completed sales and their saved totals.</p>
        </div>
        <button type="button" onClick={() => setRequest((currentRequest) => ({ ...currentRequest, refresh: currentRequest.refresh + 1 }))}
          className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-page">
          Refresh history
        </button>
      </header>

      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        {!current && <p role="status" className="p-6 text-muted">Loading sales history…</p>}
        {current?.status === 'error' && (
          <div className="space-y-4 p-6">
            <p role="alert" className="text-danger">{current.message}</p>
            <Button onClick={() => setRequest((currentRequest) => ({ ...currentRequest, refresh: currentRequest.refresh + 1 }))}>Retry loading history</Button>
          </div>
        )}
        {page && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <p className="text-sm text-muted" role="status">{page.meta.total} completed {page.meta.total === 1 ? 'sale' : 'sales'}</p>
              <p className="text-sm text-muted">Page {page.meta.current_page} of {page.meta.last_page}</p>
            </div>
            {page.data.length === 0 ? (
              <p className="px-6 py-12 text-center text-muted">No completed sales yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table aria-label="Completed sales" className="w-full whitespace-nowrap text-left text-sm">
                  <thead className="border-b border-line bg-page text-muted">
                    <tr>
                      {['Sale number', 'Transaction date', 'Total amount', 'Payment method', ''].map((label) => (
                        <th key={label || 'action'} scope="col" className="px-5 py-3 font-semibold">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {page.data.map((sale) => (
                      <tr key={sale.id}>
                        <th scope="row" className="px-5 py-4 font-semibold">{sale.sale_number}</th>
                        <td className="px-5 py-4"><time dateTime={sale.transaction_date}>{formatDate(sale.transaction_date)}</time></td>
                        <td className="px-5 py-4 tabular-nums">{formatAmount(sale.total_amount)}</td>
                        <td className="px-5 py-4">{sale.payment_method}</td>
                        <td className="px-5 py-4 text-right"><Link to={`/sales/${sale.id}`} className="font-semibold text-primary underline underline-offset-4">View details</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <footer className="flex items-center justify-between border-t border-line px-5 py-4">
              <Button disabled={page.meta.current_page <= 1} onClick={() => setRequest({ page: page.meta.current_page - 1, refresh: 0 })}>Previous</Button>
              <span className="text-sm text-muted">Page {page.meta.current_page} of {page.meta.last_page}</span>
              <Button disabled={page.meta.current_page >= page.meta.last_page} onClick={() => setRequest({ page: page.meta.current_page + 1, refresh: 0 })}>Next</Button>
            </footer>
          </>
        )}
      </div>
    </section>
  )
}
