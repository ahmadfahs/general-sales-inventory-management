import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import ProductForm from '../components/ProductForm'
import type { AuthenticatedOutlet } from '../components/layout/AuthenticatedLayout'
import { categoriesApi } from '../services/categories'
import type { CategoriesApi, Category } from '../services/categories'
import { CatalogApiError } from '../services/catalogRequest'
import { productsApi } from '../services/products'
import type { Product, ProductInput, ProductsApi } from '../services/products'
import './CatalogPage.css'

interface CatalogPageProps {
  api?: ProductsApi
  categoryApi?: Pick<CategoriesApi, 'list'>
}

type CategoryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; categories: Category[] }

interface ListRequest {
  term: string
  delay: number
}

type ListResult =
  | { request: ListRequest; status: 'ready'; products: Product[] }
  | { request: ListRequest; status: 'error'; message: string }

/**
 * Render the product form and searchable catalog using the product and category services.
 * The injectable services let the caller supply the transport used in that environment.
 */
export default function CatalogPage({ api = productsApi, categoryApi = categoriesApi }: CatalogPageProps) {
  const expire = useOutletContext<AuthenticatedOutlet | null>()?.expire
  const [categoryState, setCategoryState] = useState<CategoryState>({ status: 'loading' })
  const [categoryAttempt, setCategoryAttempt] = useState(0)
  const [search, setSearch] = useState('')
  const [listRequest, setListRequest] = useState<ListRequest>({ term: '', delay: 0 })
  const [listResult, setListResult] = useState<ListResult | null>(null)
  const [success, setSuccess] = useState('')
  const [editing, setEditing] = useState<Product | undefined>()
  const [savingProduct, setSavingProduct] = useState(false)
  const [deletingProductId, setDeletingProductId] = useState<number | null>(null)

  // Load categories independently so search retries do not reset the create form.
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    categoryApi.list(signal).then((categories) => {
      if (!signal.aborted) setCategoryState({ status: 'ready', categories })
    }).catch((error: unknown) => {
      if (signal.aborted) return
      if (error instanceof CatalogApiError && error.status === 401 && expire) {
        expire()
        return
      }
      const message = error instanceof CatalogApiError
        ? error.message
        : 'Could not load categories. Please try again.'
      setCategoryState({ status: 'error', message })
    })

    return () => controller.abort()
  }, [categoryApi, categoryAttempt, expire])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function loadProducts() {
      try {
        const products = await api.list(signal, listRequest.term)
        if (!signal.aborted) setListResult({ request: listRequest, status: 'ready', products })
      } catch (error) {
        // Canceled requests should not show a retry message for an obsolete search.
        if (signal.aborted) return
        if (error instanceof CatalogApiError && error.status === 401 && expire) {
          expire()
          return
        }
        const message = error instanceof CatalogApiError
          ? error.message
          : 'Could not load products. Please try again.'
        setListResult({ request: listRequest, status: 'error', message })
      }
    }

    const timeout = listRequest.delay ? window.setTimeout(loadProducts, listRequest.delay) : undefined
    if (timeout === undefined) void loadProducts()

    return () => {
      // Stop pending debounce work and cancel any request that already started.
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [api, expire, listRequest])

  /** Update the input immediately. Debounce nonblank terms and fetch immediately on clear. */
  function changeSearch(value: string) {
    setSearch(value)
    const term = value.trim()
    setListRequest((current) => term === current.term ? current : { term, delay: term ? 300 : 0 })
  }

  /** Retry the latest query immediately, even if it was entered while a save was pending. */
  function refreshProducts() {
    setListRequest((current) => ({ term: current.term, delay: 0 }))
  }

  async function saveProduct(input: ProductInput) {
    setSavingProduct(true)
    setSuccess('')
    try {
      // Saving a blank edit field explicitly clears it. Creation still omits blank barcodes.
      const product = editing
        ? await api.update(editing.id, { ...input, barcode: input.barcode ?? null })
        : await api.create(input)
      // Laravel decides whether the saved product still belongs in the current results.
      refreshProducts()
      setSuccess(editing ? `${product.name} was updated.` : `${product.name} was added to the catalog.`)
      if (editing) setEditing(undefined)
    } catch (error) {
      if (error instanceof CatalogApiError && error.status === 401) expire?.()
      throw error
    } finally {
      setSavingProduct(false)
    }
  }

  async function deleteProduct(product: Product) {
    if (deletingProductId !== null || !window.confirm(`Delete ${product.name} (${product.sku})? It will be removed from active use while sales and stock history are retained.`)) return
    setDeletingProductId(product.id)
    setSuccess('')
    try {
      await api.delete(product.id)
      if (editing?.id === product.id) setEditing(undefined)
      refreshProducts()
      setSuccess(`${product.name} was removed from the active catalog.`)
    } catch (error) {
      if (error instanceof CatalogApiError && error.status === 401) expire?.()
      setSuccess(error instanceof Error ? `Could not delete ${product.name}: ${error.message}` : `Could not delete ${product.name}.`)
    } finally {
      setDeletingProductId(null)
    }
  }

  // Match the request instance so a result cannot render for a newer request,
  // including when the user clears and then types the same term again.
  const result = listResult?.request === listRequest ? listResult : null
  const categoryNames = new Map(categoryState.status === 'ready'
    ? categoryState.categories.map((category) => [category.id, category.name])
    : [])

  return (
    <section className="catalog-page" aria-label="Product catalog">
      <h1>Product catalog</h1>
      <p role="status">{success}</p>
      {categoryState.status === 'loading' && <p role="status">Loading categories…</p>}
      {categoryState.status === 'error' && (
        <>
          <p className="product-error" role="alert">{categoryState.message}</p>
          <button type="button" onClick={() => {
            setCategoryState({ status: 'loading' })
            setCategoryAttempt((current) => current + 1)
          }}>Retry loading categories</button>
        </>
      )}
      {/* Key the form by product so another row never inherits the previous draft. */}
      {categoryState.status === 'ready' && (
        <ProductForm
          key={editing?.id ?? 'create'}
          categories={categoryState.categories}
          product={editing}
          onSave={saveProduct}
          onCancel={() => setEditing(undefined)}
        />
      )}
      <div className="catalog-search">
        <label>
          Search by name, SKU, or barcode
          <input type="search" value={search} maxLength={255} onChange={(event) => changeSearch(event.target.value)} />
        </label>
        <button type="button" disabled={search === ''} onClick={() => changeSearch('')}>Clear search</button>
      </div>
      {!result && <p role="status">Loading products…</p>}
      {result?.status === 'error' && (
        <>
          <p className="product-error" role="alert">{result.message}</p>
          <button type="button" onClick={refreshProducts}>Retry loading products</button>
        </>
      )}
      {result?.status === 'ready' && (
        <>
          {result.products.length === 0 ? (
            <p role="status">{listRequest.term ? 'No products found' : 'No products in the catalog yet.'}</p>
          ) : (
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
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {result.products.map((product) => (
                    <tr key={product.id}>
                      <th scope="row">{product.name}</th>
                      <td>{categoryNames.get(product.category_id) ?? (categoryState.status === 'loading' ? 'Loading…' : 'Unavailable')}</td>
                      <td>{product.sku}</td>
                      <td>{product.barcode ?? '—'}</td>
                      <td>{product.cost_price}</td>
                      <td>{product.selling_price}</td>
                      <td>{product.quantity}</td>
                      <td>{product.minimum_stock_level}</td>
                      <td>
                        <button
                          type="button"
                          aria-label={`Edit ${product.name} (${product.sku})`}
                          disabled={savingProduct || deletingProductId !== null || editing?.id === product.id || categoryState.status !== 'ready'}
                          onClick={() => {
                            setSuccess('')
                            setEditing(product)
                          }}
                        >Edit</button>
                        {' '}
                        <button type="button" aria-label={`Delete ${product.name} (${product.sku})`}
                          disabled={savingProduct || deletingProductId !== null}
                          onClick={() => { void deleteProduct(product) }}>
                          {deletingProductId === product.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </td>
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
