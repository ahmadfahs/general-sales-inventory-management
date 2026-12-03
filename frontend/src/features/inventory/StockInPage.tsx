import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, PackagePlus } from 'lucide-react'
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
    <main className="min-h-screen bg-page px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Link to="/dashboard" className="text-sm font-medium text-primary underline underline-offset-4">Back to dashboard</Link>
        <header className="mb-8 mt-6">
          <div className="mb-4 inline-flex rounded-xl bg-blue-100 p-3 text-primary"><PackagePlus aria-hidden="true" /></div>
          <h1 className="text-3xl font-bold text-ink">Stock In</h1>
          <p className="mt-2 text-muted">Record products received and update the available stock.</p>
          <Link to="/inventory/movements" className="mt-3 inline-block text-sm font-semibold text-primary underline underline-offset-4">View inventory history</Link>
        </header>

        {receipt && (
          <section role="status" className="mb-6 rounded-2xl border border-green-200 bg-green-50 p-6">
            <h2 className="font-semibold text-green-800">Stock received successfully</h2>
            <p className="mt-2 text-sm text-green-900">{receipt.product}: received {receipt.quantity_received} units.</p>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div><dt>Before</dt><dd className="mt-1 text-xl font-bold">{receipt.quantity_before}</dd></div>
              <div><dt>Received</dt><dd className="mt-1 text-xl font-bold">+{receipt.quantity_received}</dd></div>
              <div><dt>Available</dt><dd className="mt-1 text-xl font-bold">{receipt.quantity_after}</dd></div>
            </dl>
            <p className="mt-4 text-xs text-green-800">Movement reference #{receipt.movement_id}</p>
          </section>
        )}
        {formError && <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-danger">{formError}</p>}

        <section className="rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8" aria-label="Receive stock">
          {productsState.status === 'loading' && <p role="status" className="text-muted">Loading products...</p>}
          {productsState.status === 'unauthenticated' && (
            <div role="alert">
              <p className="mb-4">Sign in to receive stock. If your session expired, sign in again and reload this page.</p>
              <Button onClick={retryProducts}>Check session again</Button>
            </div>
          )}
          {productsState.status === 'error' && (
            <div>
              <p role="alert" className="mb-4 text-danger">{productsState.message}</p>
              <Button onClick={retryProducts}>Retry loading products</Button>
            </div>
          )}
          {productsState.status === 'ready' && products.length === 0 && (
            <p role="status" className="text-muted">No active products are available. Add a product to the catalog, then reload this page.</p>
          )}
          {productsState.status === 'ready' && products.length > 0 && (
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              <fieldset disabled={submitting} className="space-y-6 disabled:opacity-70">
                <div>
                  <label htmlFor="stock-in-product" className="mb-2 block text-sm font-semibold">Product <span aria-hidden="true" className="text-danger">*</span></label>
                  <select id="stock-in-product" required value={productId}
                    aria-invalid={!!errors.product_id} aria-describedby={errors.product_id ? 'stock-in-product-error' : undefined}
                    className="h-12 w-full rounded-xl border border-line bg-white px-3 focus:outline-2 focus:outline-primary"
                    onChange={(event) => { setProductId(event.target.value); setErrors((current) => ({ ...current, product_id: undefined })); setReceipt(null) }}>
                    <option value="">Select a product</option>
                    {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
                  </select>
                  {errors.product_id && <p id="stock-in-product-error" className="mt-2 text-sm text-danger">{errors.product_id}</p>}
                </div>
                {selectedProduct && <p className="rounded-xl bg-page p-4 text-sm">Current available stock: <strong>{selectedProduct.quantity} units</strong></p>}
                <TextField label="Quantity received" icon={ArrowDownToLine} type="text" inputMode="numeric" required
                  placeholder="e.g. 5" value={quantity} error={errors.quantity}
                  onChange={(event) => { setQuantity(event.target.value); setErrors((current) => ({ ...current, quantity: undefined })) }} />
                <p className="text-sm text-muted">Enter the number of units received, rather than the final stock total.</p>
                <Button type="submit" icon={PackagePlus} loading={submitting} fullWidth>{submitting ? 'Receiving stock...' : 'Receive stock'}</Button>
              </fieldset>
            </form>
          )}
        </section>
      </div>
    </main>
  )
}
