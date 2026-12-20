import { useState } from 'react'
import type { Cart } from './cart.ts'
import { cartTotalCents, formatCents, lineSubtotalCents } from './cart.ts'

interface CartPanelProps {
  cart: Cart
  onSetQuantity: (productId: number, quantity: number) => void
  onDecrease: (productId: number) => void
  onRemove: (productId: number) => void
  onClear: () => void
  onInvalidQuantityChange: (invalid: boolean) => void
  disabled?: boolean
}

/** Editable cart preview. All money values arrive as integer cents. */
export default function CartPanel({
  cart,
  onSetQuantity,
  onDecrease,
  onRemove,
  onClear,
  onInvalidQuantityChange,
  disabled = false,
}: CartPanelProps) {
  const [quantityDrafts, setQuantityDrafts] = useState<Record<number, string>>({})

  function updateQuantityDrafts(next: Record<number, string>) {
    setQuantityDrafts(next)
    onInvalidQuantityChange(Object.values(next).some((draft) =>
      !/^\d+$/.test(draft) || !Number.isSafeInteger(Number(draft)) || Number(draft) < 1))
  }

  function changeQuantity(productId: number, value: string) {
    updateQuantityDrafts({ ...quantityDrafts, [productId]: value })
    if (!/^\d+$/.test(value)) return
    const quantity = Number(value)
    if (!Number.isSafeInteger(quantity) || quantity < 1) return
    onSetQuantity(productId, quantity)
    const next = { ...quantityDrafts }
    delete next[productId]
    updateQuantityDrafts(next)
  }

  return (
    <section aria-labelledby="pos-cart-heading" className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div><h2 id="pos-cart-heading" className="text-lg font-bold">Current cart <span className="ml-1 text-sm font-medium text-muted">({cart.length})</span></h2><p className="mt-1 text-xs text-muted">Review items and quantities</p></div>
        <button type="button" onClick={() => {
          updateQuantityDrafts({})
          onClear()
        }} disabled={cart.length === 0 || disabled}
          className="text-sm font-semibold text-danger underline disabled:cursor-not-allowed disabled:opacity-50">
          Clear cart
        </button>
      </div>

      {cart.length === 0 ? (
        <p role="status" className="rounded-xl border border-dashed border-line bg-page px-4 py-8 text-center text-sm text-muted">Your cart is empty. Choose a product to get started.</p>
      ) : (
        <ul className="divide-y divide-line">
          {cart.map((line) => {
            const draft = quantityDrafts[line.productId]
            const draftIsInvalid = draft !== undefined
              && (!/^\d+$/.test(draft) || !Number.isSafeInteger(Number(draft)) || Number(draft) < 1)
            return (
              <li key={line.productId} className="space-y-2.5 py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">{line.name}</h3>
                    <p className="mt-1 text-xs text-muted">${formatCents(line.unitPriceCents)} each</p>
                  </div>
                  <button type="button" onClick={() => {
                    const next = { ...quantityDrafts }
                    delete next[line.productId]
                    updateQuantityDrafts(next)
                    onRemove(line.productId)
                  }} disabled={disabled}
                    aria-label={`Remove ${line.name} from cart`} className="text-sm font-semibold text-danger underline">
                    Remove
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => {
                      const next = { ...quantityDrafts }
                      delete next[line.productId]
                      updateQuantityDrafts(next)
                      onDecrease(line.productId)
                    }} disabled={line.quantity <= 1 || disabled}
                      aria-label={`Decrease ${line.name} quantity`}
                      className="h-9 w-9 rounded-lg border border-line text-lg font-semibold disabled:opacity-40">−</button>
                    <label className="sr-only" htmlFor={`pos-quantity-${line.productId}`}>Quantity for {line.name}</label>
                    <input
                      id={`pos-quantity-${line.productId}`}
                      type="text"
                      inputMode="numeric"
                      value={draft ?? String(line.quantity)}
                      onChange={(event) => changeQuantity(line.productId, event.target.value)}
                      disabled={disabled}
                      aria-invalid={draftIsInvalid || undefined}
                      aria-describedby={draftIsInvalid ? `pos-quantity-error-${line.productId}` : undefined}
                      className="h-9 w-16 rounded-lg border border-line text-center"
                    />
                    <button type="button" onClick={() => {
                      const next = { ...quantityDrafts }
                      delete next[line.productId]
                      updateQuantityDrafts(next)
                      onSetQuantity(line.productId, line.quantity + 1)
                    }} disabled={line.quantity === Number.MAX_SAFE_INTEGER || disabled}
                      aria-label={`Increase ${line.name} quantity`}
                      className="h-9 w-9 rounded-lg border border-line text-lg font-semibold">+</button>
                  </div>
                  <p className="text-sm font-semibold">Subtotal: {formatCents(lineSubtotalCents(line))}</p>
                </div>
                {draftIsInvalid && <p id={`pos-quantity-error-${line.productId}`} role="alert" className="text-sm text-danger">Enter a positive whole number.</p>}
              </li>
            )
          })}
        </ul>
      )}

      <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-lg font-bold">
        <span>Cart total</span>
        <span>{formatCents(cartTotalCents(cart))}</span>
      </div>
      <p className="mt-2 text-xs text-muted">Final prices and totals are confirmed during checkout.</p>
    </section>
  )
}
