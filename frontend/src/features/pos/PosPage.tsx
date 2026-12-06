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
    <section aria-label="Point of sale" className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold">Point of sale</h1>
        <p className="mt-2 text-muted">Find products, prepare the cart, and complete the sale.</p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(20rem,0.9fr)]">
        <ProductSearchPanel
          input={search.input}
          onInputChange={search.setInput}
          state={search.state}
          onRetry={search.retry}
          addingDisabled={submitting || checkoutUncertain}
          onAdd={(product) => updateCart((current) => addProduct(current, product))}
        />
        <div className="space-y-6">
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
