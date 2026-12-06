import type { Product } from '../../services/products.ts'

/** The POS keeps only the product details needed to preview a cart line. */
export interface CartLine {
  productId: number
  name: string
  sku: string
  barcode: string | null
  unitPriceCents: number
  quantity: number
}

export type Cart = CartLine[]

/** Convert Laravel's decimal price string to cents without binary float math. */
export function priceToCents(price: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(price)
  if (!match) throw new RangeError('Product price must be a non-negative amount with at most two decimals.')

  const whole = Number(match[1])
  const fraction = Number((match[2] ?? '').padEnd(2, '0'))
  const cents = whole * 100 + fraction
  if (!Number.isSafeInteger(cents)) throw new RangeError('Product price is too large to calculate safely.')
  return cents
}

/** Format integer cents without converting the amount through a floating-point number. */
export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new RangeError('Amount must be a non-negative safe integer.')
  const whole = Math.floor(cents / 100)
  const fraction = String(cents % 100).padStart(2, '0')
  return `${whole.toLocaleString()}.${fraction}`
}

function requirePositiveWholeNumber(quantity: number): void {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new RangeError('Quantity must be a positive whole number.')
  }
}

/** Add a product, or increase its existing line when the product is already present. */
export function addProduct(cart: Cart, product: Product, quantity = 1): Cart {
  requirePositiveWholeNumber(quantity)
  const existing = cart.find((line) => line.productId === product.id)
  if (existing) {
    const nextQuantity = existing.quantity + quantity
    requirePositiveWholeNumber(nextQuantity)
    return cart.map((line) => line.productId === product.id ? { ...line, quantity: nextQuantity } : line)
  }

  return [...cart, {
    productId: product.id,
    name: product.name,
    sku: product.sku,
    barcode: product.barcode,
    unitPriceCents: priceToCents(product.selling_price),
    quantity,
  }]
}

/** Set a line to an explicit positive whole-number quantity. */
export function setProductQuantity(cart: Cart, productId: number, quantity: number): Cart {
  requirePositiveWholeNumber(quantity)
  return cart.map((line) => line.productId === productId ? { ...line, quantity } : line)
}

/** Reduce a line by one, keeping it at the required minimum of one. */
export function decreaseProductQuantity(cart: Cart, productId: number): Cart {
  return cart.map((line) => line.productId === productId && line.quantity > 1
    ? { ...line, quantity: line.quantity - 1 }
    : line)
}

/** Remove one product line without affecting the remaining cart. */
export function removeProduct(cart: Cart, productId: number): Cart {
  return cart.filter((line) => line.productId !== productId)
}

/** Clearing returns a new empty cart for React state. */
export function clearCart(): Cart {
  return []
}

/** Calculate a line preview in cents and reject unsafe integer overflow. */
export function lineSubtotalCents(line: CartLine): number {
  const subtotal = line.unitPriceCents * line.quantity
  if (!Number.isSafeInteger(subtotal)) throw new RangeError('Line subtotal is too large to calculate safely.')
  return subtotal
}

/** Calculate the preview total in cents; checkout will recalculate on Laravel. */
export function cartTotalCents(cart: Cart): number {
  const total = cart.reduce((sum, line) => sum + lineSubtotalCents(line), 0)
  if (!Number.isSafeInteger(total)) throw new RangeError('Cart total is too large to calculate safely.')
  return total
}
