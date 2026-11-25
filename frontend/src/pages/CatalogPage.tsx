import { useEffect, useState } from 'react'
import ProductForm from '../components/ProductForm'
import { categoriesApi, CategoryApiError } from '../services/categories'
import type { CategoriesApi, Category } from '../services/categories'
import { productsApi, ProductApiError } from '../services/products'
import type { Product, ProductInput, ProductsApi } from '../services/products'
import './CatalogPage.css'

interface CatalogPageProps {
  api?: ProductsApi
  categoryApi?: Pick<CategoriesApi, 'list'>
}

type CatalogState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; categories: Category[]; products: Product[] }

export default function CatalogPage({ api = productsApi, categoryApi = categoriesApi }: CatalogPageProps) {
  const [catalog, setCatalog] = useState<CatalogState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    Promise.all([categoryApi.list(signal), api.list(signal)]).then(([categories, products]) => {
      if (!signal.aborted) setCatalog({ status: 'ready', categories, products })
    }).catch((error: unknown) => {
      if (signal.aborted) return
      const message = error instanceof ProductApiError || error instanceof CategoryApiError
        ? error.message
        : 'Could not load the catalog. Please try again.'
      setCatalog({ status: 'error', message })
    })

    return () => controller.abort()
  }, [api, categoryApi, attempt])

  async function saveProduct(input: ProductInput) {
    setSuccess('')
    const product = await api.create(input)
    setCatalog((current) => current.status === 'ready'
      ? { ...current, products: [...current.products, product] }
      : current)
    setSuccess(`${product.name} was added to the catalog.`)
  }

  return (
    <section className="catalog-page" aria-label="Product catalog">
      <h1>Product catalog</h1>
      <p role="status">{success}</p>
      {catalog.status === 'loading' && <p role="status">Loading catalog…</p>}
      {catalog.status === 'error' && (
        <>
          <p className="product-error" role="alert">{catalog.message}</p>
          <button type="button" onClick={() => {
            setCatalog({ status: 'loading' })
            setAttempt((current) => current + 1)
          }}>Retry</button>
        </>
      )}
      {catalog.status === 'ready' && (
        <>
          <ProductForm categories={catalog.categories} onSave={saveProduct} />
          {catalog.products.length === 0 ? <p>No products in the catalog yet.</p> : (
            <div className="catalog-table">
              <table aria-label="Saved products">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Category</th>
                    <th scope="col">SKU</th>
                    <th scope="col">Barcode</th>
                    <th scope="col">Cost price</th>
                    <th scope="col">Selling price</th>
                    <th scope="col">Stock</th>
                    <th scope="col">Minimum stock</th>
                  </tr>
                </thead>
                <tbody>
                  {catalog.products.map((product) => (
                    <tr key={product.id}>
                      <th scope="row">{product.name}</th>
                      <td>{catalog.categories.find((category) => category.id === product.category_id)?.name ?? 'Unavailable'}</td>
                      <td>{product.sku}</td>
                      <td>{product.barcode ?? '—'}</td>
                      <td>{product.cost_price}</td>
                      <td>{product.selling_price}</td>
                      <td>{product.quantity}</td>
                      <td>{product.minimum_stock_level}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
