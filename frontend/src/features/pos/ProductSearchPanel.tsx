import { Package, Search } from 'lucide-react'
import TextField from '../../components/ui/TextField.tsx'
import type { Product } from '../../services/products.ts'
import { formatCents, priceToCents } from './cart.ts'
import type { ProductSearchState } from './useProductSearch.ts'

interface ProductSearchPanelProps {
  input: string
  onInputChange: (value: string) => void
  state: ProductSearchState
  onRetry: () => void
  onAdd: (product: Product) => void
  addingDisabled?: boolean
}

function ProductVisual() {
  return <div aria-hidden="true" className="flex h-24 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 via-slate-50 to-indigo-100 text-primary transition-transform group-hover:scale-[1.02]">
    <Package className="h-10 w-10 stroke-[1.5]" />
  </div>
}

/** Searchable product catalog displayed as quick-add tiles. */
export default function ProductSearchPanel({ input, onInputChange, state, onRetry, onAdd, addingDisabled = false }: ProductSearchPanelProps) {
  return (
    <section aria-labelledby="pos-search-heading" className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="pos-search-heading" className="text-lg font-bold">Products</h2><p className="mt-1 text-xs text-muted">Select an item to add it to the current sale.</p></div>
        <span className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-muted">{state.status === 'ready' ? `${state.products.length} products` : 'Product catalog'}</span>
      </div>
      <TextField label="Search by name, SKU, or barcode" icon={Search} type="search" value={input} onChange={(event) => onInputChange(event.target.value)} placeholder="Search products..." autoComplete="off" aria-describedby="pos-search-help" />
      <p id="pos-search-help" className="sr-only">Search matches product names, SKUs, and barcodes.</p>
      <div className="mt-4" aria-live="polite" aria-busy={state.status === 'loading'}>
        {state.status === 'idle' && <p className="rounded-xl bg-page px-4 py-8 text-center text-sm text-muted">Search for a product to see available items.</p>}
        {state.status === 'invalid' && <p role="alert" className="py-8 text-center text-sm text-danger">{state.message}</p>}
        {state.status === 'loading' && <p role="status" className="rounded-xl bg-page px-4 py-8 text-center text-sm text-muted">{state.term ? 'Searching products...' : 'Loading product catalog...'}</p>}
        {state.status === 'error' && <div className="py-8 text-center"><p role="alert" className="text-sm text-danger">{state.message}</p><button type="button" onClick={onRetry} className="mt-2 font-semibold text-primary underline">Retry search</button></div>}
        {state.status === 'ready' && state.products.length === 0 && <p role="status" className="rounded-xl bg-page px-4 py-8 text-center text-sm text-muted">No products found for “{state.term}”.</p>}
        {state.status === 'ready' && state.products.length > 0 && <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
          {state.products.map((product) => <li key={product.id}>
            <button type="button" disabled={addingDisabled || product.quantity < 1} onClick={() => onAdd(product)} aria-label={`Add ${product.name} to cart`} className="group flex h-full w-full flex-col rounded-xl border border-line bg-white p-2 text-left transition hover:border-blue-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50">
              <ProductVisual />
              <span className="mt-2 line-clamp-2 min-h-10 text-sm font-semibold leading-5">{product.name}</span>
              <span className="mt-1 text-[11px] text-muted">SKU {product.sku}</span>
              <span className="mt-2 flex w-full items-center justify-between gap-1 border-t border-line pt-2"><span className="text-sm font-bold text-primary">${formatCents(priceToCents(product.selling_price))}</span><span className="text-[11px] text-muted">Stock {product.quantity}</span></span>
              <span className={`mt-2 w-full rounded-lg py-1.5 text-center text-xs font-bold ${product.quantity < 1 ? 'bg-slate-100 text-muted' : 'bg-blue-50 text-primary group-hover:bg-primary group-hover:text-white'}`}>{product.quantity < 1 ? 'Out of stock' : 'Add to sale'}</span>
            </button>
          </li>)}
        </ul>}
      </div>
    </section>
  )
}
