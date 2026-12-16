import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { History } from 'lucide-react'
import { listStockMovementProducts, listStockMovements } from '../../api/stockMovements'
import type { StockMovementFilters, StockMovementsPage, StockMovementProduct } from '../../api/stockMovements'
import { toApiError } from '../../api/client'
import Button from '../../components/ui/Button'

interface PageRequest { page: number; filters: StockMovementFilters }
interface FilterForm { product_id: string; type: string; from_date: string; to_date: string }
type PageResult = { request: PageRequest } & (
  | { status: 'ready'; page: StockMovementsPage }
  | { status: 'error'; message: string }
  | { status: 'unauthenticated' }
)

const movementLabels: Record<string, string> = {
  stock_in: 'Stock In', in: 'Stock In', stock_out: 'Stock Out', out: 'Stock Out',
  adjustment: 'Adjustment', sale: 'Sale', return: 'Return',
}

function movementReference(type: string, id: number): string {
  const label = movementLabels[type.toLowerCase()] ?? 'Movement'
  return `${label} #${id}`
}

export default function InventoryHistoryPage() {
  const [request, setRequest] = useState<PageRequest>({ page: 1, filters: {} })
  const [filterForm, setFilterForm] = useState<FilterForm>({ product_id: '', type: '', from_date: '', to_date: '' })
  const [result, setResult] = useState<PageResult | null>(null)
  const [products, setProducts] = useState<StockMovementProduct[]>([])

  useEffect(() => {
    const controller = new AbortController()
    listStockMovementProducts(controller.signal).then((items) => {
      if (!controller.signal.aborted) setProducts(items)
    }).catch(() => {
      // The history remains usable if the optional product filter list cannot load.
    })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    listStockMovements(request.page, request.filters, controller.signal).then((page) => {
      if (!controller.signal.aborted) setResult({ request, status: 'ready', page })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      const failure = toApiError(error)
      setResult(failure.kind === 'unauthenticated'
        ? { request, status: 'unauthenticated' }
        : { request, status: 'error', message: failure.message })
    })
    return () => controller.abort()
  }, [request])

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const filters: StockMovementFilters = {
      ...(filterForm.product_id ? { product_id: Number(filterForm.product_id) } : {}),
      ...(filterForm.type ? { type: filterForm.type } : {}),
      ...(filterForm.from_date ? { from_date: filterForm.from_date } : {}),
      ...(filterForm.to_date ? { to_date: filterForm.to_date } : {}),
    }
    setRequest({ page: 1, filters })
  }

  function clearFilters() {
    setFilterForm({ product_id: '', type: '', from_date: '', to_date: '' })
    setRequest({ page: 1, filters: {} })
  }

  const hasFilters = Object.values(request.filters).some(Boolean)

  // A response must belong to the current request before it can render.
  const current = result?.request === request ? result : null
  if (current?.status === 'unauthenticated') return <Navigate to="/login" replace />

  return (
    <main className="min-h-screen bg-page px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <Link to="/dashboard" className="text-sm font-medium text-primary underline underline-offset-4">Back to dashboard</Link>
        <header className="mb-8 mt-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-4 inline-flex rounded-xl bg-blue-100 p-3 text-primary"><History aria-hidden="true" /></div>
            <h1 className="text-3xl font-bold text-ink">Inventory history</h1>
            <p className="mt-2 text-muted">Review recorded stock movements, newest first.</p>
          </div>
          <Link to="/inventory/stock-in" className="rounded-xl bg-primary px-5 py-3 font-semibold text-white hover:bg-blue-700">Receive stock</Link>
        </header>

        <section aria-label="Inventory movements" className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
          <form onSubmit={applyFilters} className="mb-6 grid gap-4 rounded-xl bg-page p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-medium text-ink">Product
              <select value={filterForm.product_id} onChange={(event) => setFilterForm({ ...filterForm, product_id: event.target.value })}
                className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2">
                <option value="">All products</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">Movement type
              <select value={filterForm.type} onChange={(event) => setFilterForm({ ...filterForm, type: event.target.value })}
                className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2">
                <option value="">All types</option>
                <option value="stock_in">Stock In</option><option value="stock_out">Stock Out</option>
                <option value="sale">Sale</option><option value="adjustment">Adjustment</option><option value="return">Return</option>
              </select>
            </label>
            <label className="text-sm font-medium text-ink">From date
              <input type="date" value={filterForm.from_date} max={filterForm.to_date || undefined}
                onChange={(event) => setFilterForm({ ...filterForm, from_date: event.target.value })}
                className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-ink">To date
              <input type="date" value={filterForm.to_date} min={filterForm.from_date || undefined}
                onChange={(event) => setFilterForm({ ...filterForm, to_date: event.target.value })}
                className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2" />
            </label>
            <p className="text-xs text-muted sm:col-span-2 lg:col-span-4">Selected dates include the full calendar day. Results are ordered newest first.</p>
            <div className="flex gap-3 sm:col-span-2 lg:col-span-4">
              <Button type="submit">Apply filters</Button>
              <Button type="button" onClick={clearFilters}>Clear filters</Button>
            </div>
          </form>
          {!current && <p role="status" className="py-6 text-muted">Loading inventory history...</p>}
          {current?.status === 'error' && (
            <div className="space-y-4 py-4">
              <p role="alert" className="text-danger">{current.message}</p>
              <Button onClick={() => setRequest({ ...request })}>Retry loading history</Button>
            </div>
          )}
          {current?.status === 'ready' && (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-sm text-muted">{current.page.meta.total} {current.page.meta.total === 1 ? 'recorded movement' : 'recorded movements'}</p>
                <button type="button" className="text-sm font-semibold text-primary underline underline-offset-4"
                  onClick={() => setRequest({ ...request })}>Refresh history</button>
              </div>
              {current.page.data.length === 0 ? (
                <p className="py-8 text-center text-muted">{hasFilters
                  ? 'No movements match these filters. Adjust or clear your filters and try again.'
                  : 'No inventory movements to display. Receive stock to record your first movement.'}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full whitespace-nowrap text-left text-sm" aria-label="Stock movement history">
                    <thead className="border-b border-line bg-page text-muted">
                      <tr>
                        {['Reference', 'Date and time', 'Product', 'Type', 'Quantity', 'Before', 'After', 'Reason', 'Recorded by'].map((label) => (
                          <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {current.page.data.map((movement) => (
                        <tr key={movement.id}>
                          <th scope="row" className="px-4 py-4 font-medium">{movementReference(movement.type, movement.id)}</th>
                          <td className="px-4 py-4">{movement.created_at
                            ? <time dateTime={movement.created_at}>{new Date(movement.created_at).toLocaleString()}</time>
                            : 'Unavailable'}</td>
                          <td className="px-4 py-4">
                            <div className="font-medium">{movement.product?.name ?? 'Unavailable product'}</div>
                            <div className="mt-1 text-xs text-muted">{movement.product?.sku ?? 'Unavailable SKU'}{movement.product?.deleted ? ' · Deleted product' : ''}</div>
                          </td>
                          <td className="px-4 py-4">{movementLabels[movement.type.toLowerCase()] ?? movement.type}</td>
                          <td className="px-4 py-4 tabular-nums">{movement.quantity}</td>
                          <td className="px-4 py-4 tabular-nums">{movement.quantity_before}</td>
                          <td className="px-4 py-4 font-semibold tabular-nums">{movement.quantity_after}</td>
                          <td className="px-4 py-4">{movement.reason ?? '—'}</td>
                          <td className="px-4 py-4">{movement.user?.name ?? 'Unavailable user'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {current.page.meta.total > 0 && (
                <nav aria-label="Movement pages" className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                  <Button disabled={current.page.meta.current_page <= 1}
                    onClick={() => setRequest({ ...request, page: current.page.meta.current_page - 1 })}>Previous</Button>
                  <span className="text-sm text-muted">Page {current.page.meta.current_page} of {current.page.meta.last_page}</span>
                  <Button disabled={current.page.meta.current_page >= current.page.meta.last_page}
                    onClick={() => setRequest({ ...request, page: current.page.meta.current_page + 1 })}>Next</Button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  )
}
