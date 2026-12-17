export const navigation = [
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#workflow' },
  { label: 'Product preview', href: '#preview' },
] as const

export const featureGroups = [
  {
    id: 'catalog',
    title: 'Product catalog',
    features: [
      { title: 'Products and categories', detail: 'Organize products into categories and keep names, prices, and identifiers up to date.' },
      { title: 'Catalog search', detail: 'Find the right item by product name, SKU, or barcode.' },
    ],
  },
  {
    id: 'inventory',
    title: 'Inventory',
    features: [
      { title: 'Stock In and Stock Out', detail: 'Record received goods and stock removals with the quantities that changed.' },
      { title: 'Stock movement history', detail: 'Trace when stock changed and see quantities before and after each movement.' },
    ],
  },
  {
    id: 'sales',
    title: 'Sales and checkout',
    features: [
      { title: 'Point of sale', detail: 'Find products, build a cart, record the payment method, and complete the sale.' },
      { title: 'Sales history and details', detail: 'Open completed transactions and review the original items, prices, and totals.' },
    ],
  },
] as const

export const workflow = [
  { title: 'Organize the catalog', detail: 'Set up products, categories, prices, and identifiers.' },
  { title: 'Receive and manage stock', detail: 'Record stock arrivals and removals as they happen.' },
  { title: 'Complete a sale', detail: 'Build the cart and check out. Sold quantities come out of stock.' },
  { title: 'Review the activity', detail: 'Look back at sales details and the stock movement history.' },
] as const
