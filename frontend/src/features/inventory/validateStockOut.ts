export interface StockOutErrors {
  product_id?: string
  quantity?: string
  reason?: string
}

export function validateStockOut(productId: string, quantity: string, activeProductIds: number[], reason: string): StockOutErrors {
  const errors: StockOutErrors = {}
  if (!activeProductIds.includes(Number(productId))) errors.product_id = 'Please select an active product.'
  if (!/^\d+$/.test(quantity.trim()) || !Number.isSafeInteger(Number(quantity)) || Number(quantity) < 1) {
    errors.quantity = 'Enter a whole-number quantity greater than zero.'
  }
  if (reason.length > 255) errors.reason = 'The reason may not be longer than 255 characters.'
  return errors
}
