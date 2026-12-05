import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addProduct,
  cartTotalCents,
  clearCart,
  decreaseProductQuantity,
  lineSubtotalCents,
  priceToCents,
  removeProduct,
  setProductQuantity,
} from '../src/features/pos/cart.ts'

const mouse = {
  id: 1, name: 'Mouse', sku: 'M-1', barcode: '000123', selling_price: '19.99', quantity: 3,
}
const keyboard = {
  id: 2, name: 'Keyboard', sku: 'K-2', barcode: null, selling_price: '42.50', quantity: 8,
}

test('adding a product creates one cart line with its unit price in cents', () => {
  const cart = addProduct([], mouse)
  assert.deepEqual(cart, [{
    productId: 1, name: 'Mouse', sku: 'M-1', barcode: '000123', unitPriceCents: 1999, quantity: 1,
  }])
})

test('adding the same product again increases the existing line', () => {
  const cart = addProduct(addProduct([], mouse), mouse)
  assert.equal(cart.length, 1)
  assert.equal(cart[0].quantity, 2)
})

test('quantity can be increased or decreased without going below one', () => {
  const cart = addProduct([], mouse)
  assert.equal(setProductQuantity(cart, mouse.id, 4)[0].quantity, 4)
  assert.equal(decreaseProductQuantity(setProductQuantity(cart, mouse.id, 4), mouse.id)[0].quantity, 3)
  assert.equal(decreaseProductQuantity(cart, mouse.id)[0].quantity, 1)
  for (const invalid of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => setProductQuantity(cart, mouse.id, invalid), RangeError)
  }
})

test('removing and clearing products produces the expected cart', () => {
  const cart = addProduct(addProduct([], mouse), keyboard)
  assert.deepEqual(removeProduct(cart, mouse.id).map(({ productId }) => productId), [keyboard.id])
  assert.deepEqual(clearCart(), [])
})

test('line subtotals and cart preview total use integer cents', () => {
  const cart = addProduct(addProduct([], mouse, 3), keyboard, 2)
  assert.equal(lineSubtotalCents(cart[0]), 5997)
  assert.equal(cartTotalCents(cart), 14497)
  assert.equal(cartTotalCents([]), 0)
})

test('price parsing rejects malformed values and safely handles decimal strings', () => {
  assert.equal(priceToCents('0.5'), 50)
  assert.equal(priceToCents('19.99'), 1999)
  for (const price of ['-1.00', '1.999', '1e2', 'abc', '90071992547410.00']) {
    assert.throws(() => priceToCents(price), RangeError)
  }
})
