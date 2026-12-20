import { useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { AuthenticatedOutlet } from '../../components/layout/AuthenticatedLayout.tsx'
import { productsApi } from '../../services/products.ts'
import type { ProductsApi } from '../../services/products.ts'
import { SalesApiError, salesApi } from '../../services/sales.ts'
import type { PaymentMethod, SalesApi, Sale } from '../../services/sales.ts'
import { addProduct, clearCart, decreaseProductQuantity, removeProduct, setProductQuantity } from './cart.ts'
import type { Cart } from './cart.ts'
import CartPanel from './CartPanel.tsx'
import CheckoutPanel from './CheckoutPanel.tsx'
import ProductSearchPanel from './ProductSearchPanel.tsx'
import { useProductSearch } from './useProductSearch.ts'

interface PosPageProps {
  productApi?: Pick<ProductsApi, 'list'>
  checkoutApi?: Pick<SalesApi, 'create'>
}

function makeSalePayload(cart: Cart, paymentMethod: PaymentMethod) {
  return {
    payment_method: paymentMethod,
    items: cart.map((line) => ({ product_id: line.productId, quantity: line.quantity })),
  }
}

/** Authenticated point-of-sale workspace for searching, cart editing, and checkout. */
export default function PosPage({ productApi = productsApi, checkoutApi = salesApi }: PosPageProps) {
  const expire = useOutletContext<AuthenticatedOutlet | null>()?.expire
  const search = useProductSearch(productApi, expire)
  const [cart, setCart] = useState(() => clearCart())
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('')
  const [invalidQuantity, setInvalidQuantity] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutUncertain, setCheckoutUncertain] = useState(false)
  const [checkoutError, setCheckoutError] = useState<{ message: string; fieldErrors: Record<string, string[]> } | null>(null)
  const [completedSale, setCompletedSale] = useState<Sale | null>(null)
  const submittingRef = useRef(false)
  const idempotencyKeyRef = useRef<string | null>(null)

  function updateCart(update: (current: Cart) => Cart) {
    if (submittingRef.current || checkoutUncertain) return
    setCart(update)
    setCheckoutError(null)
    setCompletedSale(null)
  }

  async function completeSale(retryUncertain = false) {
    if (submittingRef.current || (checkoutUncertain && !retryUncertain) || cart.length === 0 || !paymentMethod || invalidQuantity
      || cart.some((line) => !Number.isSafeInteger(line.quantity) || line.quantity < 1)) return

    const idempotencyKey = idempotencyKeyRef.current ?? globalThis.crypto.randomUUID()
    idempotencyKeyRef.current = idempotencyKey
    submittingRef.current = true
    setSubmitting(true)
    setCheckoutError(null)
    try {
      const sale = await checkoutApi.create(makeSalePayload(cart, paymentMethod), idempotencyKey)
      setCompletedSale(sale)
      setCart(clearCart())
      setInvalidQuantity(false)
      setCheckoutUncertain(false)
      idempotencyKeyRef.current = null
      search.retry()
    } catch (error) {
      const failure = error instanceof SalesApiError
        ? error
        : new SalesApiError('uncertain', 'The sale may already have been completed. Verify it before retrying.')
      if (failure.kind === 'unauthenticated') expire?.()
      if (failure.kind === 'uncertain') {
        setCheckoutUncertain(true)
        setCheckoutError(null)
      } else {
        if (failure.kind === 'validation' || failure.kind === 'conflict') {
          idempotencyKeyRef.current = null
          setCheckoutUncertain(false)
        }
        setCheckoutError({ message: failure.message, fieldErrors: failure.fieldErrors })
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <section aria-label="Point of sale" className="mx-auto max-w-[1500px] space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Store checkout</p>
          <h1 aria-label="Point of sale" className="mt-1 text-3xl font-bold tracking-tight">POS</h1>
          <p className="mt-1 text-sm text-muted">Process sales quickly and easily.</p>
        </div>
        <div className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-primary">Products · Cart · Payment</div>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(21rem,.85fr)]">
        <ProductSearchPanel
          input={search.input}
          onInputChange={search.setInput}
          state={search.state}
          onRetry={search.retry}
          addingDisabled={submitting || checkoutUncertain}
          onAdd={(product) => updateCart((current) => addProduct(current, product))}
        />
        <div className="space-y-4 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto xl:overscroll-contain xl:pb-1">
          <CartPanel
            cart={cart}
            disabled={submitting || checkoutUncertain}
            onInvalidQuantityChange={setInvalidQuantity}
            onSetQuantity={(productId, quantity) => updateCart((current) => setProductQuantity(current, productId, quantity))}
            onDecrease={(productId) => updateCart((current) => decreaseProductQuantity(current, productId))}
            onRemove={(productId) => updateCart((current) => removeProduct(current, productId))}
            onClear={() => updateCart(() => clearCart())}
          />
          <CheckoutPanel
            cart={cart}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={(method) => {
              setPaymentMethod(method)
              setCheckoutError(null)
            }}
            onCompleteSale={completeSale}
            onRetryUncertainCheckout={() => completeSale(true)}
            submitting={submitting}
            outcomeUncertain={checkoutUncertain}
            invalidQuantity={invalidQuantity}
            error={checkoutError}
            completedSale={completedSale}
          />
        </div>
      </div>
    </section>
  )
}
