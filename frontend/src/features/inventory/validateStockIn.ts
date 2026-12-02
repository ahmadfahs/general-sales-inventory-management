export interface StockInErrors {
  product_id?: string
  quantity?: string
}

export function validateStockIn(productId: string, quantity: string, activeProductIds: number[]): StockInErrors {
  const errors: StockInErrors = {}
  if (!activeProductIds.includes(Number(productId))) {
    errors.product_id = 'Please select an active product.'
  }
  if (!/^\d+$/.test(quantity.trim()) || !Number.isSafeInteger(Number(quantity)) || Number(quantity) < 1) {
    errors.quantity = 'Enter a whole-number quantity greater than zero.'
  }
  return errors
}
