import { Search } from 'lucide-react'
import Button from '../../components/ui/Button.tsx'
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

/** Search field and selectable product results. */
export default function ProductSearchPanel({
  input,
  onInputChange,
  state,
  onRetry,
  onAdd,
  addingDisabled = false,
}: ProductSearchPanelProps) {
  return (
    <section aria-labelledby="pos-search-heading" className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <h2 id="pos-search-heading" className="mb-4 text-xl font-bold">Find products</h2>
      <TextField
        label="Search by name, SKU, or barcode"
        icon={Search}
        type="search"
        value={input}
        onChange={(event) => onInputChange(event.target.value)}
        placeholder="Start typing a product name or code"
        autoComplete="off"
        aria-describedby="pos-search-help"
      />
      <p id="pos-search-help" className="mt-2 text-sm text-muted">Search matches product names, SKUs, and barcodes.</p>

      <div className="mt-5 space-y-3" aria-live="polite" aria-busy={state.status === 'loading'}>
        {state.status === 'idle' && <p className="text-sm text-muted">Enter a product name, SKU, or barcode to search.</p>}
        {state.status === 'invalid' && <p role="alert" className="text-sm text-danger">{state.message}</p>}
        {state.status === 'loading' && <p role="status" className="text-sm text-muted">Searching products…</p>}
        {state.status === 'error' && (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-danger">{state.message}</p>
            <button type="button" onClick={onRetry} className="font-semibold text-primary underline">Retry search</button>
          </div>
        )}
        {state.status === 'ready' && state.products.length === 0 && (
          <p role="status" className="text-sm text-muted">No products found for “{state.term}”.</p>
        )}
        {state.status === 'ready' && state.products.length > 0 && (
          <ul className="divide-y divide-line">
            {state.products.map((product) => (
              <li key={product.id} className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold">{product.name}</h3>
                  <p className="mt-1 text-sm text-muted">
                    SKU: {product.sku}{product.barcode ? ` · Barcode: ${product.barcode}` : ''}
                  </p>
                  <p className="mt-1 text-sm">Price: {formatCents(priceToCents(product.selling_price))} · Available: {product.quantity}</p>
                </div>
                <Button disabled={addingDisabled} onClick={() => onAdd(product)} aria-label={`Add ${product.name} to cart`}>Add to cart</Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
