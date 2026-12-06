import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { AuthenticatedOutlet } from '../../components/layout/AuthenticatedLayout.tsx'
import { productsApi } from '../../services/products.ts'
import type { ProductsApi } from '../../services/products.ts'
import { addProduct, clearCart, decreaseProductQuantity, removeProduct, setProductQuantity } from './cart.ts'
import CartPanel from './CartPanel.tsx'
import ProductSearchPanel from './ProductSearchPanel.tsx'
import { useProductSearch } from './useProductSearch.ts'

interface PosPageProps {
  productApi?: Pick<ProductsApi, 'list'>
}

/** Authenticated point-of-sale workspace for searching and preparing a cart preview. */
export default function PosPage({ productApi = productsApi }: PosPageProps) {
  const expire = useOutletContext<AuthenticatedOutlet | null>()?.expire
  const search = useProductSearch(productApi, expire)
  const [cart, setCart] = useState(() => clearCart())

  return (
    <section aria-label="Point of sale" className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold">Point of sale</h1>
        <p className="mt-2 text-muted">Find products and prepare the customer's cart.</p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(20rem,0.9fr)]">
        <ProductSearchPanel
          input={search.input}
          onInputChange={search.setInput}
          state={search.state}
          onRetry={search.retry}
          onAdd={(product) => setCart((current) => addProduct(current, product))}
        />
        <CartPanel
          cart={cart}
          onSetQuantity={(productId, quantity) => setCart((current) => setProductQuantity(current, productId, quantity))}
          onDecrease={(productId) => setCart((current) => decreaseProductQuantity(current, productId))}
          onRemove={(productId) => setCart((current) => removeProduct(current, productId))}
          onClear={() => setCart(clearCart())}
        />
      </div>
    </section>
  )
}
