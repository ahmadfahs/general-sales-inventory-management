import type { StockOutPayload } from '../../api/stockOut'

export function prepareStockOutSubmission(productId: number, quantity: number, reason: string, previous: StockOutPayload | null): StockOutPayload {
  if (previous?.product_id === productId && previous.quantity === quantity && (previous.reason ?? '') === reason) return previous
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  const submissionId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  return { submission_id: submissionId, product_id: productId, quantity, ...(reason ? { reason } : {}) }
}

export function loadStockOutSubmission(userId: number): StockOutPayload | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`stock-out-pending:${userId}`) ?? 'null')
    return saved && typeof saved.submission_id === 'string'
      && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.submission_id)
      && Number.isSafeInteger(saved.product_id) && saved.product_id > 0
      && Number.isSafeInteger(saved.quantity) && saved.quantity > 0
      && (saved.reason === undefined || (typeof saved.reason === 'string' && saved.reason.length <= 255)) ? saved : null
  } catch {
    return null
  }
}

export function saveStockOutSubmission(userId: number, submission: StockOutPayload | null): void {
  try {
    if (submission) sessionStorage.setItem(`stock-out-pending:${userId}`, JSON.stringify(submission))
    else sessionStorage.removeItem(`stock-out-pending:${userId}`)
  } catch {
    // The page still retains the retry ID in memory when browser storage is unavailable.
  }
}
