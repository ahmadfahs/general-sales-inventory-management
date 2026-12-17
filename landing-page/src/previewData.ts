export type PreviewProduct = {
  name: string
  sku: string
  category: string
  priceCents: number
  stock: number
  minimumStock: number
  illustration: 'lamp' | 'bottle' | 'tote' | 'clock' | 'notebook'
}

const lamp: PreviewProduct = {
  name: 'Aster Desk Lamp', sku: 'LGT-104', category: 'Lighting', priceCents: 4800,
  stock: 24, minimumStock: 5, illustration: 'lamp',
}
const bottle: PreviewProduct = {
  name: 'Ridgeline Bottle', sku: 'DRK-214', category: 'Drinkware', priceCents: 2400,
  stock: 16, minimumStock: 5, illustration: 'bottle',
}
const tote: PreviewProduct = {
  name: 'Harbor Canvas Tote', sku: 'ACC-116', category: 'Accessories', priceCents: 1800,
  stock: 38, minimumStock: 5, illustration: 'tote',
}
const clock: PreviewProduct = {
  name: 'Forma Wall Clock', sku: 'ACC-208', category: 'Accessories', priceCents: 3200,
  stock: 4, minimumStock: 5, illustration: 'clock',
}
const notebook: PreviewProduct = {
  name: 'Kinfolk Notebook', sku: 'STN-106', category: 'Stationery', priceCents: 1200,
  stock: 0, minimumStock: 6, illustration: 'notebook',
}

export const previewProducts = [lamp, bottle, tote, clock, notebook]

export const previewSale = {
  reference: 'Sale #1042',
  payment: 'Card',
  time: 'May 18 · 10:42 AM',
  lines: [
    { product: lamp, quantity: 1 },
    { product: bottle, quantity: 2 },
    { product: tote, quantity: 1 },
  ],
}

// Derive checkout totals and sale movements from the same fictional line items.
export const saleTotalCents = previewSale.lines.reduce(
  (total, { product, quantity }) => total + product.priceCents * quantity,
  0,
)

type Movement = {
  product: PreviewProduct
  label: 'Stock In' | 'Stock Out' | 'Sale'
  change: number
  time: string
}

const recentChanges: Movement[] = [
  { product: lamp, label: 'Stock In', change: 12, time: 'May 18 · 11:18 AM' },
  { product: clock, label: 'Stock Out', change: -2, time: 'May 18 · 11:06 AM' },
  ...previewSale.lines.map(({ product, quantity }): Movement => ({
    product, label: 'Sale', change: -quantity, time: previewSale.time,
  })),
]

// Replay newest to oldest from the current stock so repeat movements agree.
const stockBySku = new Map(previewProducts.map((product) => [product.sku, product.stock]))
export const previewMovements = recentChanges.map((movement) => {
  const { product, change } = movement
  const after = stockBySku.get(product.sku) ?? product.stock
  const before = after - change
  stockBySku.set(product.sku, before)
  return { ...movement, before, after }
})

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function formatMoney(cents: number) {
  return currency.format(cents / 100)
}
