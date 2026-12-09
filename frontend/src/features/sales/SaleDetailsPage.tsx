import { useEffect, useState } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom'
import Button from '../../components/ui/Button.tsx'
import type { AuthenticatedOutlet } from '../../components/layout/AuthenticatedLayout.tsx'
import { SalesHistoryApiError, salesHistoryApi } from '../../services/sales.ts'
import type { CompletedSale, SalesHistoryApi } from '../../services/sales.ts'

interface Request { id: number; refresh: number }
type Result =
  | { request: Request; status: 'ready'; sale: CompletedSale }
  | { request: Request; status: 'missing' }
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

export default function SaleDetailsPage({ apiClient = salesHistoryApi }: { apiClient?: SalesHistoryApi }) {
  const { id: rawId } = useParams()
  const id = Number(rawId)
  const validId = Number.isSafeInteger(id) && id > 0
  const { expire } = useOutletContext<AuthenticatedOutlet>()
  const [refresh, setRefresh] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    if (!validId) return
    const request = { id, refresh }
    const controller = new AbortController()
    apiClient.getById(request.id, controller.signal).then((sale) => {
      if (!controller.signal.aborted) setResult({ request, status: 'ready', sale })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      if (error instanceof SalesHistoryApiError && error.kind === 'unauthenticated') {
        expire()
        setResult({ request, status: 'unauthenticated' })
      } else if (error instanceof SalesHistoryApiError && error.kind === 'not_found') {
        setResult({ request, status: 'missing' })
      } else {
        setResult({
          request,
          status: 'error',
          message: error instanceof Error ? error.message : 'Could not load this sale.',
        })
      }
    })
    return () => controller.abort()
  }, [apiClient, expire, id, refresh, validId])

  const current = result?.request.id === id && result.request.refresh === refresh ? result : null
  if (current?.status === 'unauthenticated') return <Navigate to="/login" replace state={{ sessionExpired: true }} />
  const retry = () => setRefresh((currentRefresh) => currentRefresh + 1)

  return (
    <section>
      <Link to="/sales/history" className="text-sm font-medium text-primary underline underline-offset-4">Back to sales history</Link>
      <header className="mb-8 mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-primary">Sales</p>
          <h1 className="text-3xl font-bold text-ink">Sale details</h1>
          <p className="mt-2 text-muted">Original products, prices, and totals recorded at checkout.</p>
        </div>
        <button type="button" onClick={retry} className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-page">Refresh sale</button>
      </header>

      {!validId && (
        <div className="rounded-2xl border border-line bg-white p-6">
          <p role="alert" className="font-semibold">This sale could not be found.</p>
          <p className="mt-2 text-muted">The sale number in this address is not valid.</p>
        </div>
      )}
      {validId && !current && <p role="status" className="rounded-2xl border border-line bg-white p-6 text-muted">Loading sale details…</p>}
      {current?.status === 'missing' && (
        <div className="rounded-2xl border border-line bg-white p-6">
          <p role="alert" className="font-semibold">This sale could not be found.</p>
          <p className="mt-2 text-muted">It may have been removed or the address may be incorrect.</p>
        </div>
      )}
      {current?.status === 'error' && (
        <div className="space-y-4 rounded-2xl border border-line bg-white p-6">
          <p role="alert" className="text-danger">{current.message}</p>
          <Button onClick={retry}>Retry loading sale</Button>
        </div>
      )}
      {current?.status === 'ready' && (
        <>
          <section aria-label="Sale summary" className="mb-6 rounded-2xl border border-line bg-white p-6 shadow-sm">
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="text-sm text-muted">Sale number</dt><dd className="mt-1 font-semibold">{current.sale.sale_number}</dd></div>
              <div><dt className="text-sm text-muted">Transaction date</dt><dd className="mt-1"><time dateTime={current.sale.transaction_date}>{formatDate(current.sale.transaction_date)}</time></dd></div>
              <div><dt className="text-sm text-muted">Status</dt><dd className="mt-1">{current.sale.status}</dd></div>
              <div><dt className="text-sm text-muted">Payment method</dt><dd className="mt-1">{current.sale.payment_method}</dd></div>
            </dl>
          </section>
          <section aria-label="Purchased products" className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
            <div className="border-b border-line px-5 py-4"><h2 className="text-lg font-bold">Purchased products</h2></div>
            <div className="overflow-x-auto">
              <table aria-label="Sale items" className="w-full whitespace-nowrap text-left text-sm">
                <thead className="border-b border-line bg-page text-muted">
                  <tr>{['Product', 'Quantity', 'Original unit price', 'Subtotal'].map((label) => <th key={label} scope="col" className="px-5 py-3 font-semibold">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {current.sale.items.map((item, index) => (
                    <tr key={`${item.product_id}-${index}`}>
                      <th scope="row" className="px-5 py-4 font-medium">{item.product_name || 'Product details unavailable'}</th>
                      <td className="px-5 py-4 tabular-nums">{item.quantity}</td>
                      <td className="px-5 py-4 tabular-nums">{formatAmount(item.unit_price)}</td>
                      <td className="px-5 py-4 tabular-nums">{formatAmount(item.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-line bg-page">
                  <tr><th scope="row" colSpan={3} className="px-5 py-4 text-right font-bold">Total</th><td className="px-5 py-4 font-bold tabular-nums">{formatAmount(current.sale.total_amount)}</td></tr>
                </tfoot>
              </table>
            </div>
          </section>
        </>
      )}
    </section>
  )
}
