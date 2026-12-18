import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpRight, Boxes, Check, Clock3, Package, PackagePlus, Search, ShieldCheck, TriangleAlert } from 'lucide-react'
import { listStockInProducts, receiveStock } from '../../api/stockIn'
import type { StockInPayload, StockInReceipt } from '../../api/stockIn'
import { getCurrentUser } from '../../api/auth'
import { toApiError } from '../../api/client'
import type { Product } from '../../services/products'
import Button from '../../components/ui/Button'
import TextField from '../../components/ui/TextField'
import { validateStockIn } from './validateStockIn'
import type { StockInErrors } from './validateStockIn'
import { loadStockInSubmission, prepareStockInSubmission, saveStockInSubmission } from './stockInSubmission'

type ProductsState =
  | { status: 'loading' }
  | { status: 'ready'; products: Product[] }
  | { status: 'error'; message: string }
  | { status: 'unauthenticated' }

export default function StockInPage() {
  const [productsState, setProductsState] = useState<ProductsState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [errors, setErrors] = useState<StockInErrors>({})
  const [formError, setFormError] = useState('')
  const [receipt, setReceipt] = useState<StockInReceipt | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const userIdRef = useRef<number | null>(null)
  const pendingSubmissionRef = useRef<StockInPayload | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getCurrentUser(), listStockInProducts(controller.signal)]).then(([user, products]) => {
      if (!controller.signal.aborted) {
        userIdRef.current = user.id
        pendingSubmissionRef.current = loadStockInSubmission(user.id)
        setProductsState({ status: 'ready', products })
      }
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      const failure = toApiError(error)
      setProductsState(failure.kind === 'unauthenticated'
        ? { status: 'unauthenticated' }
        : { status: 'error', message: failure.message })
    })
    return () => controller.abort()
  }, [attempt])

  const products = productsState.status === 'ready' ? productsState.products : []
  const selectedProduct = products.find((product) => String(product.id) === productId)
  const lowStockCount = products.filter((product) => product.quantity <= product.minimum_stock_level).length
  const totalUnits = products.reduce((total, product) => total + product.quantity, 0)

  function retryProducts() {
    setFormError('')
    setProductsState({ status: 'loading' })
    setAttempt((current) => current + 1)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const userId = userIdRef.current
    if (submittingRef.current || productsState.status !== 'ready' || userId === null) return
    setReceipt(null)
    setFormError('')
    const validation = validateStockIn(productId, quantity, products.map((product) => product.id))
    setErrors(validation)
    if (Object.keys(validation).length) return

    submittingRef.current = true
    setSubmitting(true)
    const submittedProductId = Number(productId)
    try {
      const submission = prepareStockInSubmission(submittedProductId, Number(quantity), pendingSubmissionRef.current)
      pendingSubmissionRef.current = submission
      saveStockInSubmission(userId, submission)
      const result = await receiveStock(submission)
      pendingSubmissionRef.current = null
      saveStockInSubmission(userId, null)
      // Keep the confirmed receipt even if the following read fails. Never retry the POST.
      setReceipt(result)
      setQuantity('')
      setProductsState((current) => current.status === 'ready'
        ? { status: 'ready', products: current.products.map((product) => product.id === submittedProductId
          ? { ...product, quantity: result.quantity_after } : product) }
        : current)
      try {
        const refreshed = await listStockInProducts()
        setProductsState({ status: 'ready', products: refreshed })
        if (!refreshed.some((product) => product.id === submittedProductId)) setProductId('')
      } catch (error) {
        const failure = toApiError(error)
        if (failure.kind === 'unauthenticated') setProductsState({ status: 'unauthenticated' })
        setFormError('Stock was saved, but the product list could not be refreshed. Reload before recording another receipt.')
        if (failure.kind !== 'unauthenticated') {
          setProductsState({ status: 'error', message: 'Could not refresh products.' })
        }
      }
    } catch (error) {
      const failure = toApiError(error)
      if (failure.kind === 'validation' || failure.kind === 'forbidden') {
        pendingSubmissionRef.current = null
        saveStockInSubmission(userId, null)
      }
      if (failure.kind === 'unauthenticated') setProductsState({ status: 'unauthenticated' })
      setErrors({
        product_id: failure.fieldErrors.product_id?.[0],
        quantity: failure.fieldErrors.quantity?.[0],
      })
      setFormError(failure.kind === 'network' || failure.kind === 'server'
        ? `${failure.message} Try again with the same product and quantity to confirm this receipt.`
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
          <h1 className="text-3xl font-bold tracking-tight text-ink">Receive stock</h1>
          <p className="mt-1 text-sm text-muted">Record incoming products and keep your inventory up to date.</p>
        </div>
        <Link to="/inventory/movements" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink shadow-sm transition hover:border-blue-200 hover:text-primary">
          <Clock3 className="h-4 w-4" aria-hidden="true" /> Inventory history <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-primary"><Package className="h-6 w-6" aria-hidden="true" /></span>
          <div><p className="text-sm text-muted">Active products</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{productsState.status === 'ready' ? products.length : '—'}</p></div>
        </section>
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><TriangleAlert className="h-6 w-6" aria-hidden="true" /></span>
          <div><p className="text-sm text-muted">Products at low stock</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{productsState.status === 'ready' ? lowStockCount : '—'}</p></div>
        </section>
        <section className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><Boxes className="h-6 w-6" aria-hidden="true" /></span>
          <div><p className="text-sm text-muted">Units currently in stock</p><p className="mt-0.5 text-2xl font-bold tabular-nums">{productsState.status === 'ready' ? totalUnits.toLocaleString() : '—'}</p></div>
        </section>
      </div>

      {receipt && (
        <section role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6">
          <div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-5 w-5" aria-hidden="true" /></span><div className="min-w-0 flex-1">
            <h2 className="font-semibold text-emerald-900">Stock received successfully</h2><p className="mt-1 text-sm text-emerald-800">{receipt.product}: {receipt.quantity_received} units added to inventory.</p>
            <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-emerald-200 pt-4 text-sm text-emerald-900">
              <div><dt className="text-emerald-700">Previous stock</dt><dd className="mt-1 text-xl font-bold">{receipt.quantity_before}</dd></div><div><dt className="text-emerald-700">Received</dt><dd className="mt-1 text-xl font-bold">+{receipt.quantity_received}</dd></div><div><dt className="text-emerald-700">New total</dt><dd className="mt-1 text-xl font-bold">{receipt.quantity_after}</dd></div>
            </dl><p className="mt-3 text-xs text-emerald-700">Movement reference #{receipt.movement_id}</p>
          </div></div>
        </section>
      )}
      {formError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-danger">{formError}</p>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.8fr)]">
        <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm" aria-label="Receive stock">
          <div className="border-b border-line px-5 py-4 sm:px-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-primary"><PackagePlus className="h-5 w-5" aria-hidden="true" /></span><div><h2 className="font-bold text-ink">New stock receipt</h2><p className="mt-0.5 text-sm text-muted">Select a product and enter the quantity received.</p></div></div></div>
          <div className="p-5 sm:p-6">
            {productsState.status === 'loading' && <p role="status" className="py-8 text-center text-sm text-muted">Loading products...</p>}
            {productsState.status === 'unauthenticated' && <div role="alert" className="space-y-4"><p className="text-sm text-muted">Sign in to receive stock. If your session expired, sign in again and reload this page.</p><Button onClick={retryProducts}>Check session again</Button></div>}
            {productsState.status === 'error' && <div className="space-y-4"><p role="alert" className="text-sm text-danger">{productsState.message}</p><Button onClick={retryProducts}>Retry loading products</Button></div>}
            {productsState.status === 'ready' && products.length === 0 && <div role="status" className="rounded-xl border border-dashed border-line bg-page px-5 py-10 text-center"><Package className="mx-auto h-8 w-8 text-muted" aria-hidden="true" /><p className="mt-3 font-semibold">No products to receive</p><p className="mt-1 text-sm text-muted">Add a product to the catalog, then reload this page.</p><Link to="/products" className="mt-4 inline-flex text-sm font-semibold text-primary hover:underline">Go to products <ArrowUpRight className="ml-1 h-4 w-4" /></Link></div>}
            {productsState.status === 'ready' && products.length > 0 && (
              <form onSubmit={handleSubmit} noValidate>
                <fieldset disabled={submitting} className="space-y-5 disabled:opacity-70">
                  <div><label htmlFor="stock-in-product" className="mb-2 block text-sm font-semibold">Product <span aria-hidden="true" className="text-danger">*</span></label>
                    <select id="stock-in-product" required value={productId} aria-invalid={!!errors.product_id} aria-describedby={errors.product_id ? 'stock-in-product-error' : undefined}
                      className="h-12 w-full rounded-xl border border-line bg-white px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      onChange={(event) => { setProductId(event.target.value); setErrors((current) => ({ ...current, product_id: undefined })); setReceipt(null) }}>
                      <option value="">Choose a product to receive</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
                    </select>{errors.product_id && <p id="stock-in-product-error" className="mt-2 text-sm text-danger">{errors.product_id}</p>}
                  </div>
                  {selectedProduct ? <div className="flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/70 p-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted">Current available stock</p><p className="mt-1 font-semibold text-ink">{selectedProduct.name}</p><p className="mt-0.5 text-xs text-muted">SKU {selectedProduct.sku}</p></div><div className="text-right"><p className="text-2xl font-bold tabular-nums text-primary">{selectedProduct.quantity}</p><p className="text-xs text-muted">units</p></div></div> : <div className="flex items-center gap-3 rounded-xl border border-dashed border-line bg-page p-4 text-sm text-muted"><Search className="h-5 w-5 shrink-0" aria-hidden="true" />Product stock details will appear here when selected.</div>}
                  <TextField label="Quantity received" icon={ArrowDownToLine} type="text" inputMode="numeric" required placeholder="Enter units received" value={quantity} error={errors.quantity} onChange={(event) => { setQuantity(event.target.value); setErrors((current) => ({ ...current, quantity: undefined })) }} />
                  <div className="flex items-start gap-2 rounded-lg bg-page px-3 py-2.5 text-xs leading-relaxed text-muted"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />Enter the number of new units received. Inventory will be increased by this amount.</div>
                  <Button type="submit" icon={PackagePlus} loading={submitting} fullWidth>{submitting ? 'Recording receipt...' : 'Confirm stock received'}</Button>
                </fieldset>
              </form>
            )}
          </div>
        </section>

        <aside className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm" aria-label="Products and stock levels">
          <div className="border-b border-line px-5 py-4"><h2 className="font-bold text-ink">Product stock levels</h2><p className="mt-0.5 text-sm text-muted">Choose an item to receive stock.</p></div>
          {productsState.status === 'ready' && products.length > 0 ? <ul className="divide-y divide-line">
            {products.slice(0, 6).map((product) => { const low = product.quantity <= product.minimum_stock_level; const active = product.id === selectedProduct?.id; return <li key={product.id}>
              <button type="button" onClick={() => { setProductId(String(product.id)); setErrors((current) => ({ ...current, product_id: undefined })); setReceipt(null) }} className={'flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-page ' + (active ? 'bg-blue-50/70' : '')}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><Package className="h-5 w-5" aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink">{product.name}</span><span className="mt-0.5 block truncate text-xs text-muted">{product.sku}</span></span><span className="text-right"><span className="block text-sm font-bold tabular-nums">{product.quantity}</span><span className={'mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ' + (low ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700')}>{low ? 'Low stock' : 'In stock'}</span></span>
              </button></li> })}
          </ul> : productsState.status === 'loading' ? <p role="status" className="p-5 text-sm text-muted">Loading stock levels...</p> : null}
          {productsState.status === 'ready' && products.length > 6 && <Link to="/products" className="flex items-center justify-between border-t border-line px-5 py-3 text-sm font-semibold text-primary hover:bg-page">View all products <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link>}
          {productsState.status === 'ready' && products.length > 0 && <div className="border-t border-line bg-page/70 px-5 py-3 text-xs text-muted">Showing {Math.min(products.length, 6)} of {products.length} products</div>}
        </aside>
      </div>
    </div>
  )
}
