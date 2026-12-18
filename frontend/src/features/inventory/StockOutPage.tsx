import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpRight, Boxes, Check, Clock3, Package, PackageMinus, Search, ShieldAlert, TriangleAlert } from 'lucide-react'
import { getCurrentUser } from '../../api/auth'
import { toApiError } from '../../api/client'
import { listStockOutProducts, removeStock } from '../../api/stockOut'
import type { StockOutPayload, StockOutReceipt } from '../../api/stockOut'
import type { Product } from '../../services/products'
import Button from '../../components/ui/Button'
import TextField from '../../components/ui/TextField'
import { validateStockOut } from './validateStockOut'
import type { StockOutErrors } from './validateStockOut'
import { loadStockOutSubmission, prepareStockOutSubmission, saveStockOutSubmission } from './stockOutSubmission'

type ProductsState =
  | { status: 'loading' }
  | { status: 'ready'; products: Product[] }
  | { status: 'error'; message: string }
  | { status: 'unauthenticated' }

export default function StockOutPage() {
  const [productsState, setProductsState] = useState<ProductsState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<StockOutErrors>({})
  const [formError, setFormError] = useState('')
  const [receipt, setReceipt] = useState<StockOutReceipt | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const userIdRef = useRef<number | null>(null)
  const pendingSubmissionRef = useRef<StockOutPayload | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getCurrentUser(), listStockOutProducts(controller.signal)]).then(([user, products]) => {
      if (!controller.signal.aborted) {
        userIdRef.current = user.id
        pendingSubmissionRef.current = loadStockOutSubmission(user.id)
        setProductsState({ status: 'ready', products })
      }
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      const failure = toApiError(error)
      setProductsState(failure.kind === 'unauthenticated' ? { status: 'unauthenticated' } : { status: 'error', message: failure.message })
    })
    return () => controller.abort()
  }, [attempt])

  const products = productsState.status === 'ready' ? productsState.products : []
  const selectedProduct = products.find((product) => String(product.id) === productId)
  const lowStockCount = products.filter((product) => product.quantity > 0 && product.quantity <= product.minimum_stock_level).length
  const outOfStockCount = products.filter((product) => product.quantity === 0).length
  const requestedQuantity = /^\d+$/.test(quantity.trim()) ? Number(quantity) : null
  const exceedsAvailable = selectedProduct !== undefined && requestedQuantity !== null && requestedQuantity > selectedProduct.quantity

  async function refreshProducts() {
    const refreshed = await listStockOutProducts()
    setProductsState({ status: 'ready', products: refreshed })
    if (!refreshed.some((product) => product.id === Number(productId))) setProductId('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const userId = userIdRef.current
    if (submittingRef.current || productsState.status !== 'ready' || userId === null) return
    setReceipt(null)
    setFormError('')
    const validation = validateStockOut(productId, quantity, products.map((product) => product.id), reason)
    setErrors(validation)
    if (Object.keys(validation).length) return

    submittingRef.current = true
    setSubmitting(true)
    const submittedProductId = Number(productId)
    try {
      const submission = prepareStockOutSubmission(submittedProductId, Number(quantity), reason.trim(), pendingSubmissionRef.current)
      pendingSubmissionRef.current = submission
      saveStockOutSubmission(userId, submission)
      const result = await removeStock(submission)
      pendingSubmissionRef.current = null
      saveStockOutSubmission(userId, null)
      setReceipt(result)
      setQuantity('')
      setReason('')
      setProductsState((current) => current.status === 'ready'
        ? { status: 'ready', products: current.products.map((product) => product.id === submittedProductId
          ? { ...product, quantity: result.quantity_after } : product) }
        : current)
      try {
        await refreshProducts()
      } catch {
        setFormError('Stock was saved, but the product list could not be refreshed. Reload before recording another removal.')
        setProductsState({ status: 'error', message: 'Could not refresh products.' })
      }
    } catch (error) {
      const failure = toApiError(error)
      if (failure.kind === 'validation' || failure.kind === 'forbidden') {
        pendingSubmissionRef.current = null
        saveStockOutSubmission(userId, null)
      }
      if (failure.kind === 'unauthenticated') setProductsState({ status: 'unauthenticated' })
      setErrors({
        product_id: failure.fieldErrors.product_id?.[0],
        quantity: failure.fieldErrors.quantity?.[0],
        reason: failure.fieldErrors.reason?.[0],
      })
      setFormError(failure.kind === 'network' || failure.kind === 'server'
        ? `${failure.message} Retry with the same product, quantity, and reason to confirm this removal.`
        : failure.message)
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary"><Boxes className="h-4 w-4" aria-hidden="true" /> Inventory management</div>
          <h1 className="text-3xl font-bold tracking-tight text-ink">Remove stock</h1>
          <p className="mt-1 text-sm text-muted">Record damaged, lost, or manually removed items from inventory.</p>
        </div>
        <Link to="/inventory/movements" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink shadow-sm transition hover:border-blue-200 hover:text-primary">
          <Clock3 className="h-4 w-4" aria-hidden="true" /> Inventory history <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-primary"><Package className="h-6 w-6" aria-hidden="true" /></span><div><p className="text-sm text-muted">Active products</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{productsState.status === 'ready' ? products.length : '—'}</p></div></section>
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><TriangleAlert className="h-6 w-6" aria-hidden="true" /></span><div><p className="text-sm text-muted">Products at low stock</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{productsState.status === 'ready' ? lowStockCount : '—'}</p></div></section>
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-danger"><PackageMinus className="h-6 w-6" aria-hidden="true" /></span><div><p className="text-sm text-muted">Out of stock</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{productsState.status === 'ready' ? outOfStockCount : '—'}</p></div></section>
      </div>

      {receipt && <section role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6"><div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-5 w-5" aria-hidden="true" /></span><div className="min-w-0 flex-1"><h2 className="font-semibold text-emerald-900">Stock removed successfully</h2><p className="mt-1 text-sm text-emerald-800">{receipt.product}: {receipt.quantity_removed} units removed from inventory.</p><dl className="mt-4 grid grid-cols-3 gap-3 border-t border-emerald-200 pt-4 text-sm text-emerald-900"><div><dt className="text-emerald-700">Previous stock</dt><dd className="mt-1 text-xl font-bold">{receipt.quantity_before}</dd></div><div><dt className="text-emerald-700">Removed</dt><dd className="mt-1 text-xl font-bold">−{receipt.quantity_removed}</dd></div><div><dt className="text-emerald-700">New total</dt><dd className="mt-1 text-xl font-bold">{receipt.quantity_after}</dd></div></dl><p className="mt-3 text-xs text-emerald-700">Movement reference #{receipt.movement_id}</p></div></div></section>}
      {formError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-danger">{formError}</p>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.8fr)]">
        <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm" aria-label="Remove stock">
          <div className="border-b border-line px-5 py-4 sm:px-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-danger"><PackageMinus className="h-5 w-5" aria-hidden="true" /></span><div><h2 className="font-bold text-ink">Record stock removal</h2><p className="mt-0.5 text-sm text-muted">Select a product and enter the number of units to remove.</p></div></div></div>
          <div className="p-5 sm:p-6">
            {productsState.status === 'loading' && <p role="status" className="py-8 text-center text-sm text-muted">Loading products...</p>}
            {productsState.status === 'unauthenticated' && <div role="alert" className="space-y-4"><p className="text-sm text-muted">Sign in to remove stock. If your session expired, sign in again and reload this page.</p><Button onClick={() => { setProductsState({ status: 'loading' }); setAttempt((current) => current + 1) }}>Check session again</Button></div>}
            {productsState.status === 'error' && <div className="space-y-4"><p role="alert" className="text-sm text-danger">{productsState.message}</p><Button onClick={() => { setProductsState({ status: 'loading' }); setAttempt((current) => current + 1) }}>Retry loading products</Button></div>}
            {productsState.status === 'ready' && products.length === 0 && <div role="status" className="rounded-xl border border-dashed border-line bg-page px-5 py-10 text-center"><Package className="mx-auto h-8 w-8 text-muted" aria-hidden="true" /><p className="mt-3 font-semibold">No active products are available.</p><p className="mt-1 text-sm text-muted">Add a product to the catalog, then reload this page.</p><Link to="/products" className="mt-4 inline-flex text-sm font-semibold text-primary hover:underline">Go to products <ArrowUpRight className="ml-1 h-4 w-4" /></Link></div>}
            {productsState.status === 'ready' && products.length > 0 && <form onSubmit={handleSubmit} noValidate>
              <fieldset disabled={submitting} className="space-y-5 disabled:opacity-70">
                <div><label htmlFor="stock-out-product" className="mb-2 block text-sm font-semibold">Product <span aria-hidden="true" className="text-danger">*</span></label><select id="stock-out-product" required value={productId} aria-invalid={!!errors.product_id} aria-describedby={errors.product_id ? 'stock-out-product-error' : undefined} className="h-12 w-full rounded-xl border border-line bg-white px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" onChange={(event) => { setProductId(event.target.value); setErrors((current) => ({ ...current, product_id: undefined })); setReceipt(null) }}><option value="">Choose a product to remove</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku} · {product.quantity} available</option>)}</select>{errors.product_id && <p id="stock-out-product-error" className="mt-2 text-sm text-danger">{errors.product_id}</p>}</div>
                {selectedProduct ? <div className="flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/70 p-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted">Current available stock</p><p className="mt-1 font-semibold text-ink">{selectedProduct.name}</p><p className="mt-0.5 text-xs text-muted">SKU {selectedProduct.sku}</p></div><div className="text-right"><p className="text-2xl font-bold tabular-nums text-primary">{selectedProduct.quantity}</p><p className="text-xs text-muted">units</p></div></div> : <div className="flex items-center gap-3 rounded-xl border border-dashed border-line bg-page p-4 text-sm text-muted"><Search className="h-5 w-5 shrink-0" aria-hidden="true" />Select a product to check its available balance.</div>}
                <div><TextField label="Quantity to remove" icon={ArrowDownToLine} type="text" inputMode="numeric" required placeholder="Enter units to remove" value={quantity} error={errors.quantity} onChange={(event) => { setQuantity(event.target.value); setErrors((current) => ({ ...current, quantity: undefined })) }} />{exceedsAvailable && <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-danger"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />Only {selectedProduct?.quantity} units are available. Lower the quantity before submitting.</p>}{selectedProduct && selectedProduct.quantity === 0 && <p className="mt-2 flex items-start gap-2 text-sm text-danger"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />This product has no available stock to remove.</p>}</div>
                <div><label htmlFor="stock-out-reason" className="mb-2 block text-sm font-semibold">Reason <span className="font-normal text-muted">(optional)</span></label><textarea id="stock-out-reason" maxLength={255} rows={3} value={reason} aria-invalid={!!errors.reason} aria-describedby={errors.reason ? 'stock-out-reason-error' : undefined} placeholder="e.g. Damaged, expired, or lost items" className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" onChange={(event) => { setReason(event.target.value); setErrors((current) => ({ ...current, reason: undefined })) }} />{errors.reason && <p id="stock-out-reason-error" className="mt-2 text-sm text-danger">{errors.reason}</p>}<p className="mt-1.5 text-xs text-muted">Optional · up to 255 characters</p></div>
                <div className="flex items-start gap-2 rounded-lg bg-page px-3 py-2.5 text-xs leading-relaxed text-muted"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />You can remove all available units, but the quantity cannot exceed the current stock balance.</div>
                <Button type="submit" icon={PackageMinus} loading={submitting} fullWidth>{submitting ? 'Recording removal...' : 'Confirm stock removal'}</Button>
              </fieldset>
            </form>}
          </div>
        </section>

        <aside className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm" aria-label="Products and stock levels"><div className="border-b border-line px-5 py-4"><h2 className="font-bold text-ink">Product stock levels</h2><p className="mt-0.5 text-sm text-muted">Choose an item to remove stock.</p></div>
          {productsState.status === 'ready' && products.length > 0 ? <ul className="divide-y divide-line">{products.slice(0, 6).map((product) => { const out = product.quantity === 0; const low = !out && product.quantity <= product.minimum_stock_level; const active = product.id === selectedProduct?.id; return <li key={product.id}><button type="button" onClick={() => { setProductId(String(product.id)); setErrors((current) => ({ ...current, product_id: undefined, quantity: undefined })); setReceipt(null) }} className={'flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-page ' + (active ? 'bg-blue-50/70' : '')}><span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' + (out ? 'bg-red-50 text-danger' : 'bg-slate-100 text-slate-500')}><Package className="h-5 w-5" aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink">{product.name}</span><span className="mt-0.5 block truncate text-xs text-muted">{product.sku}</span></span><span className="text-right"><span className="block text-sm font-bold tabular-nums">{product.quantity}</span><span className={'mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ' + (out ? 'bg-red-50 text-red-700' : low ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700')}>{out ? 'Out of stock' : low ? 'Low stock' : 'In stock'}</span></span></button></li>})}</ul> : productsState.status === 'loading' ? <p role="status" className="p-5 text-sm text-muted">Loading stock levels...</p> : null}
          {productsState.status === 'ready' && products.length > 6 && <Link to="/products" className="flex items-center justify-between border-t border-line px-5 py-3 text-sm font-semibold text-primary hover:bg-page">View all products <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link>}
          {productsState.status === 'ready' && products.length > 0 && <div className="border-t border-line bg-page/70 px-5 py-3 text-xs text-muted">Showing {Math.min(products.length, 6)} of {products.length} products</div>}
        </aside>
      </div>
    </div>
  )
}
