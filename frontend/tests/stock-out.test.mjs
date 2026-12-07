import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const page = await readFile(new URL('../src/features/inventory/StockOutPage.tsx', import.meta.url), 'utf8')
const api = await readFile(new URL('../src/api/stockOut.ts', import.meta.url), 'utf8')
const routes = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const navigation = await readFile(new URL('../src/components/layout/AuthenticatedLayout.tsx', import.meta.url), 'utf8')

test('stock out uses the authenticated API and captures the optional reason', () => {
  assert.match(api, /ensureCsrfCookie\(\)/)
  assert.match(api, /api\.post<StockOutReceipt>\('\/api\/stock-out'/)
  assert.match(page, /name="reason"|id="stock-out-reason"/)
  assert.match(page, /Retry with the same product, quantity, and reason/)
})

test('stock out route and navigation are available', () => {
  assert.match(routes, /path="\/inventory\/stock-out"/)
  assert.match(navigation, /label: 'Remove stock'/)
})

test('stock out form handles empty, invalid, and authenticated states', () => {
  assert.match(page, /No active products are available/)
  assert.match(page, /productsState\.status === 'unauthenticated'/)
  assert.match(page, /disabled=\{submitting\}/)
})
