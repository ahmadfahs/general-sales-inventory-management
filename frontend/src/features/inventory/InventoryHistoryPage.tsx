import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  Boxes,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Package,
  PackageMinus,
  PackagePlus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from 'lucide-react'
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

function movementTone(type: string): string {
  switch (type.toLowerCase()) {
    case 'stock_in': case 'in': case 'return':
      return 'bg-emerald-50 text-emerald-700'
    case 'stock_out': case 'out':
      return 'bg-red-50 text-red-700'
    case 'sale':
      return 'bg-blue-50 text-blue-700'
    case 'adjustment':
      return 'bg-amber-50 text-amber-700'
    default:
      return 'bg-slate-100 text-slate-700'
  }
}

function movementQuantity(type: string, quantity: number): string {
  const normalizedType = type.toLowerCase()
  if (['stock_out', 'out', 'sale'].includes(normalizedType)) return `−${Math.abs(quantity)}`
  if (['stock_in', 'in', 'return'].includes(normalizedType)) return `+${Math.abs(quantity)}`
  return String(quantity)
}

interface ProductFilterSelectProps {
  products: StockMovementProduct[]
  value: string
  onChange: (value: string) => void
}

function ProductFilterSelect({ products, value, onChange }: ProductFilterSelectProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selectedProduct = products.find((product) => String(product.id) === value)
  const visibleProducts = products.filter((product) => `${product.name} ${product.sku}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))

  useEffect(() => {
    if (!open) return
    function closeOnOutsideClick(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  function chooseProduct(productId: string) {
    onChange(productId)
    setOpen(false)
    setSearch('')
    triggerRef.current?.focus()
  }

  return (
    <div ref={rootRef} className="relative mt-2">
      <button ref={triggerRef} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls="inventory-product-options" onClick={() => setOpen((current) => !current)} className="flex h-11 w-full items-center justify-between rounded-xl border border-line bg-white pl-3 pr-4 text-left text-sm font-normal text-ink transition hover:border-blue-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <span className="min-w-0 truncate">{selectedProduct ? `${selectedProduct.name} (${selectedProduct.sku})` : 'All products'}</span>
        <ChevronDown aria-hidden="true" className={'ml-3 mr-0.5 h-4 w-4 shrink-0 text-muted transition-transform ' + (open ? 'rotate-180' : '')} />
      </button>
      {open && <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-line bg-white shadow-xl shadow-slate-900/10">
        <div className="border-b border-line p-2.5">
          <div className="flex h-9 items-center gap-2 rounded-lg border border-line bg-slate-50 px-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15"><Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" /><input autoComplete="off" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products..." aria-label="Search products" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />{search && <button type="button" onClick={() => setSearch('')} aria-label="Clear product search" className="rounded p-1 text-muted hover:bg-white hover:text-ink"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>}</div>
        </div>
        <div id="inventory-product-options" role="listbox" aria-label="Products" className="max-h-60 overflow-y-auto p-1.5">
          <button type="button" role="option" aria-selected={!value} onClick={() => chooseProduct('')} className={'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition ' + (!value ? 'bg-blue-50 font-semibold text-primary' : 'text-ink hover:bg-slate-50')}><span>All products</span>{!value && <Check className="h-4 w-4" aria-hidden="true" />}</button>
          {visibleProducts.map((product) => { const active = value === String(product.id); return <button key={product.id} type="button" role="option" aria-selected={active} onClick={() => chooseProduct(String(product.id))} className={'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition ' + (active ? 'bg-blue-50 text-primary' : 'text-ink hover:bg-slate-50')}><span className="min-w-0"><span className={'block truncate text-sm ' + (active ? 'font-semibold' : 'font-medium')}>{product.name}</span><span className="mt-0.5 block truncate text-xs text-muted">SKU {product.sku}</span></span>{active && <Check className="ml-3 h-4 w-4 shrink-0" aria-hidden="true" />}</button>})}
          {visibleProducts.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">No products found.</p>}
        </div>
        <div className="border-t border-line bg-slate-50/70 px-3 py-2 text-xs text-muted">{visibleProducts.length} {visibleProducts.length === 1 ? 'product' : 'products'}</div>
      </div>}
    </div>
  )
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

  const movementCount = current?.status === 'ready' ? current.page.meta.total : null
  const movementPage = current?.status === 'ready' ? current.page.meta.current_page : null
  const pageCount = current?.status === 'ready' ? current.page.data.length : null

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary"><Boxes className="h-4 w-4" aria-hidden="true" /> Inventory management</div>
          <h1 className="text-3xl font-bold tracking-tight text-ink">Inventory history</h1>
          <p className="mt-1 text-sm text-muted">Review stock movements across your store, newest first.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/inventory/stock-out" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink shadow-sm transition hover:border-red-200 hover:text-danger"><PackageMinus className="h-4 w-4" aria-hidden="true" /> Remove stock</Link>
          <Link to="/inventory/stock-in" className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"><PackagePlus className="h-4 w-4" aria-hidden="true" /> Receive stock</Link>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-primary"><Boxes className="h-6 w-6" aria-hidden="true" /></span><div><p className="text-sm text-muted">Total movements</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{movementCount ?? '—'}</p></div></section>
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><CalendarDays className="h-6 w-6" aria-hidden="true" /></span><div><p className="text-sm text-muted">Current page</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{movementPage ?? '—'}<span className="ml-1 text-sm font-medium text-muted">of {current?.status === 'ready' ? current.page.meta.last_page : '—'}</span></p></div></section>
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><Package className="h-6 w-6" aria-hidden="true" /></span><div><p className="text-sm text-muted">Movements on this page</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{pageCount ?? '—'}</p></div></section>
      </div>

      <section aria-label="Inventory movement history" className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-primary"><Clock3 className="h-5 w-5" aria-hidden="true" /></span><div><h2 className="font-bold text-ink">Stock movements</h2><p className="mt-0.5 text-sm text-muted">Filter and review your inventory activity.</p></div></div>
          <button type="button" disabled={!current || current.status === 'error'} onClick={() => setRequest({ ...request })} className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"><RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh</button>
        </div>

        <form onSubmit={applyFilters} className="grid gap-4 border-b border-line bg-slate-50/70 p-5 sm:grid-cols-2 xl:grid-cols-4 sm:p-6">
          <div className="text-sm font-semibold text-ink"><span>Product</span><ProductFilterSelect products={products} value={filterForm.product_id} onChange={(product_id) => setFilterForm({ ...filterForm, product_id })} /></div>
          <label className="text-sm font-semibold text-ink">Movement type
            <select value={filterForm.type} onChange={(event) => setFilterForm({ ...filterForm, type: event.target.value })} className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 font-normal focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20">
              <option value="">All types</option><option value="stock_in">Stock In</option><option value="stock_out">Stock Out</option><option value="sale">Sale</option><option value="adjustment">Adjustment</option><option value="return">Return</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-ink">From date
            <input type="date" value={filterForm.from_date} max={filterForm.to_date || undefined} onChange={(event) => setFilterForm({ ...filterForm, from_date: event.target.value })} className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 font-normal focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
          </label>
          <label className="text-sm font-semibold text-ink">To date
            <input type="date" value={filterForm.to_date} min={filterForm.from_date || undefined} onChange={(event) => setFilterForm({ ...filterForm, to_date: event.target.value })} className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 font-normal focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 xl:col-span-4">
            <p className="flex items-center gap-2 text-xs text-muted"><SlidersHorizontal className="h-4 w-4" aria-hidden="true" />Dates include the full day. Results are ordered newest first.</p>
            <div className="flex gap-2"><button type="button" onClick={clearFilters} className="h-10 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink transition hover:bg-page">Clear filters</button><button type="submit" className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Apply filters</button></div>
          </div>
        </form>

        <div>
          {!current && <div role="status" className="flex flex-col items-center px-5 py-14 text-center"><Clock3 className="h-8 w-8 animate-pulse text-primary" aria-hidden="true" /><p className="mt-3 font-semibold text-ink">Loading inventory history...</p><p className="mt-1 text-sm text-muted">Fetching the latest stock movements.</p></div>}
          {current?.status === 'error' && <div className="flex flex-col items-center px-5 py-14 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-danger"><TriangleAlert className="h-6 w-6" aria-hidden="true" /></span><p className="mt-3 font-semibold text-ink">Could not load inventory history</p><p role="alert" className="mt-1 max-w-lg text-sm text-danger">{current.message}</p><Button onClick={() => setRequest({ ...request })}>Retry loading history</Button></div>}
          {current?.status === 'ready' && <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3 sm:px-6"><p role="status" className="text-sm text-muted">Showing <span className="font-semibold text-ink">{current.page.data.length}</span> of <span className="font-semibold text-ink">{current.page.meta.total}</span> movements</p><span className="text-xs text-muted">Page {current.page.meta.current_page} of {current.page.meta.last_page}</span></div>
            {current.page.data.length === 0 ? <div className="flex flex-col items-center px-5 py-14 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-primary"><Boxes className="h-6 w-6" aria-hidden="true" /></span><h3 className="mt-3 font-semibold text-ink">{hasFilters ? 'No matching movements' : 'No inventory movements yet'}</h3><p className="mt-1 max-w-md text-sm text-muted">{hasFilters ? 'No movements match these filters. Adjust your dates or clear the filters to see more results.' : 'Stock changes will appear here after you receive or remove inventory.'}</p>{hasFilters ? <button type="button" onClick={clearFilters} className="mt-4 text-sm font-semibold text-primary hover:underline">Clear filters</button> : <Link to="/inventory/stock-in" className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-blue-700"><Package className="h-4 w-4" aria-hidden="true" /> Receive stock</Link>}</div> : <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm" aria-label="Stock movement history"><thead className="border-b border-line bg-slate-50 text-xs uppercase tracking-wide text-muted"><tr>{['Reference', 'Date and time', 'Product', 'Type', 'Quantity', 'Before', 'After', 'Reason', 'Recorded by'].map((label) => <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y divide-line">{current.page.data.map((movement) => <tr key={movement.id} className="transition hover:bg-blue-50/30"><th scope="row" className="px-4 py-4 font-semibold text-primary">{movementReference(movement.type, movement.id)}</th><td className="px-4 py-4 text-muted">{movement.created_at ? <time dateTime={movement.created_at}>{new Date(movement.created_at).toLocaleString()}</time> : 'Unavailable'}</td><td className="px-4 py-4"><div className="font-semibold text-ink">{movement.product?.name ?? 'Unavailable product'}</div><div className="mt-1 text-xs text-muted">{movement.product?.sku ?? 'Unavailable SKU'}{movement.product?.deleted ? ' · Deleted product' : ''}</div></td><td className="px-4 py-4"><span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ' + movementTone(movement.type)}>{movementLabels[movement.type.toLowerCase()] ?? movement.type}</span></td><td className={'px-4 py-4 font-semibold tabular-nums ' + (['stock_out', 'out', 'sale'].includes(movement.type.toLowerCase()) ? 'text-danger' : ['stock_in', 'in', 'return'].includes(movement.type.toLowerCase()) ? 'text-success' : 'text-ink')}>{movementQuantity(movement.type, movement.quantity)}</td><td className="px-4 py-4 tabular-nums text-muted">{movement.quantity_before}</td><td className="px-4 py-4 font-semibold tabular-nums text-ink">{movement.quantity_after}</td><td className="max-w-52 truncate px-4 py-4 text-muted" title={movement.reason ?? undefined}>{movement.reason ?? '—'}</td><td className="px-4 py-4 text-ink">{movement.user?.name ?? 'Unavailable user'}</td></tr>)}</tbody></table></div>}
            {current.page.meta.total > 0 && <nav aria-label="Movement pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white px-5 py-4 sm:px-6"><p className="text-sm text-muted">Page {current.page.meta.current_page} of {current.page.meta.last_page}</p><div className="flex items-center gap-2"><button type="button" aria-label="Previous page" disabled={current.page.meta.current_page <= 1} onClick={() => setRequest({ ...request, page: current.page.meta.current_page - 1 })} className="inline-flex h-10 items-center gap-1 rounded-lg border border-line px-3 text-sm font-semibold text-ink transition hover:bg-page disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous</button><button type="button" aria-label="Next page" disabled={current.page.meta.current_page >= current.page.meta.last_page} onClick={() => setRequest({ ...request, page: current.page.meta.current_page + 1 })} className="inline-flex h-10 items-center gap-1 rounded-lg border border-line px-3 text-sm font-semibold text-ink transition hover:bg-page disabled:cursor-not-allowed disabled:opacity-40">Next <ChevronRight className="h-4 w-4" aria-hidden="true" /></button></div></nav>}
          </>}
        </div>
      </section>
    </div>
  )
}
