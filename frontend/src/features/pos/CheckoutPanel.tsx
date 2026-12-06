import Button from '../../components/ui/Button.tsx'
import { cartTotalCents, formatCents, priceToCents } from './cart.ts'
import type { Cart } from './cart.ts'
import type { PaymentMethod, Sale } from '../../services/sales.ts'

interface CheckoutPanelProps {
  cart: Cart
  paymentMethod: PaymentMethod | ''
  onPaymentMethodChange: (method: PaymentMethod) => void
  onCompleteSale: () => void
  onRetryUncertainCheckout: () => void
  submitting: boolean
  outcomeUncertain: boolean
  invalidQuantity: boolean
  error: { message: string; fieldErrors: Record<string, string[]> } | null
  completedSale: Sale | null
}

const paymentMethods: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD', label: 'Card' },
  { value: 'OTHER', label: 'Other' },
]

/** Checkout controls and the authoritative receipt returned by Laravel. */
export default function CheckoutPanel({
  cart,
  paymentMethod,
  onPaymentMethodChange,
  onCompleteSale,
  onRetryUncertainCheckout,
  submitting,
  outcomeUncertain,
  invalidQuantity,
  error,
  completedSale,
}: CheckoutPanelProps) {
  const cartHasItems = cart.length > 0
  const previewTotal = cartTotalCents(cart)
  const disabled = !cartHasItems || !paymentMethod || invalidQuantity || submitting || outcomeUncertain

  return (
    <section aria-labelledby="pos-checkout-heading" className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <h2 id="pos-checkout-heading" className="text-xl font-bold">Checkout</h2>

      {completedSale ? (
        <div role="status" aria-label="Sale completed" className="mt-4 space-y-4 rounded-xl border border-green-200 bg-green-50 p-4">
          <div>
            <p className="font-bold text-green-900">Sale completed</p>
            <p className="mt-1 text-sm text-green-900">Sale number: <strong>{completedSale.sale_number}</strong></p>
          </div>
          <ul className="space-y-2 text-sm text-green-950">
            {completedSale.items.map((item, index) => (
              <li key={`${item.product_id}-${index}`} className="flex justify-between gap-3">
                <span>{item.product_name} × {item.quantity} at {formatCents(priceToCents(item.unit_price))}</span>
                <span>{formatCents(priceToCents(item.subtotal))}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t border-green-200 pt-3 font-bold text-green-950">
            <span>Final total</span>
            <span>{formatCents(priceToCents(completedSale.total_amount))}</span>
          </div>
          <p className="text-sm text-green-900">Payment method: {completedSale.payment_method}</p>
        </div>
      ) : (
        <>
          <fieldset disabled={submitting || outcomeUncertain} className="mt-4">
            <legend className="mb-2 text-sm font-semibold">Payment method</legend>
            <div className="grid grid-cols-3 gap-2">
              {paymentMethods.map((method) => (
                <label key={method.value} className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold ${
                  paymentMethod === method.value ? 'border-primary bg-blue-50 text-primary' : 'border-line'
                }`}>
                  <input
                    type="radio"
                    name="payment-method"
                    value={method.value}
                    checked={paymentMethod === method.value}
                    onChange={() => onPaymentMethodChange(method.value)}
                    aria-label={method.label}
                  />
                  {method.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-lg font-bold">
            <span>Order total</span>
            <span>{formatCents(previewTotal)}</span>
          </div>
          <p className="mt-2 text-xs text-muted">Laravel calculates the final prices and total when the sale is saved.</p>

          {outcomeUncertain && (
            <div role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-bold">Checkout result is unconfirmed.</p>
              <p className="mt-1">The sale may already have completed. Retry safely with the same checkout key to retrieve the saved result without creating a duplicate.</p>
              <Button fullWidth loading={submitting} disabled={submitting} onClick={onRetryUncertainCheckout} className="mt-3">
                {submitting ? 'Checking sale…' : 'Retry checkout safely'}
              </Button>
            </div>
          )}
          {!cartHasItems && <p className="mt-3 text-sm text-muted">Add at least one item to complete the sale.</p>}
          {invalidQuantity && <p role="alert" className="mt-3 text-sm text-danger">Correct the invalid cart quantity before checkout.</p>}
          {error && (
            <div role="alert" className="mt-3 space-y-1 text-sm text-danger">
              <p>{error.message}</p>
              {Object.entries(error.fieldErrors).flatMap(([field, messages]) => messages.map((message, index) => (
                <p key={`${field}-${index}`}>{message}</p>
              )))}
            </div>
          )}

          <div className="mt-5">
            <Button fullWidth loading={submitting} disabled={disabled} onClick={onCompleteSale}>
              {submitting ? 'Completing sale…' : 'Complete Sale'}
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
