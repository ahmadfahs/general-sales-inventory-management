import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { AlertTriangle, Check, ChevronDown, Image, LoaderCircle, Package, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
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
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)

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
      setFormOpen(false)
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
      if (editing?.id === product.id) {
        setEditing(undefined)
        setFormOpen(false)
      }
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
  const visibleProducts = result?.status === 'ready' ? result.products.filter((product) => {
    if (categoryFilter !== 'all' && String(product.category_id) !== categoryFilter) return false
    if (stockFilter === 'active' && product.quantity <= product.minimum_stock_level) return false
    if (stockFilter === 'low' && (product.quantity <= 0 || product.quantity > product.minimum_stock_level)) return false
    if (stockFilter === 'out' && product.quantity > 0) return false
    return true
  }) : []

  return (
    <section className="catalog-page" aria-label="Product catalog">
      <header className="catalog-heading">
        <div><p className="catalog-eyebrow">CATALOG MANAGEMENT</p><h1>Products</h1><p className="catalog-subtitle">Manage your product catalog</p></div>
        <button type="button" className="catalog-primary" onClick={() => { setEditing(undefined); setFormOpen((open) => !open); setSuccess('') }} aria-expanded={formOpen && !editing}>
          {formOpen && !editing ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />} {formOpen && !editing ? 'Close form' : 'Add Product'}
        </button>
      </header>
      {success && <p role="status" className="catalog-success"><Check aria-hidden="true" />{success}</p>}
      {categoryState.status === 'loading' && <p className="catalog-hint" role="status">Loading categories…</p>}
      {categoryState.status === 'error' && (
        <>
          <p className="catalog-error" role="alert">{categoryState.message}</p>
          <button className="catalog-secondary" type="button" onClick={() => {
            setCategoryState({ status: 'loading' })
            setCategoryAttempt((current) => current + 1)
          }}>Retry loading categories</button>
        </>
      )}
      {/* Key the form by product so another row never inherits the previous draft. */}
      {categoryState.status === 'ready' && (formOpen || editing) && (
        <div className="catalog-form-card">
          <div className="catalog-form-heading"><div><p className="catalog-eyebrow">PRODUCT DETAILS</p><h2>{editing ? 'Edit product' : 'Add a product'}</h2></div>
            {editing && <button type="button" className="catalog-icon-button" aria-label="Cancel editing" onClick={() => setEditing(undefined)}><X aria-hidden="true" /></button>}
          </div>
        <ProductForm
          key={editing?.id ?? 'create'}
          categories={categoryState.categories}
          product={editing}
          onSave={saveProduct}
          onCancel={() => { setEditing(undefined); setFormOpen(false) }}
        />
        </div>
      )}
      <div className="catalog-toolbar">
        <label className="catalog-search"><Search aria-hidden="true" /><span className="sr-only">Search by name, SKU, or barcode</span>
          <input type="search" placeholder="Search products…" value={search} maxLength={255} onChange={(event) => changeSearch(event.target.value)} />
          {search && <button type="button" aria-label="Clear search" onClick={() => changeSearch('')}><X aria-hidden="true" /></button>}
        </label>
        <label className="catalog-select"><span className="sr-only">Filter by category</span><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
          <option value="all">All Categories</option>{categoryState.status === 'ready' && categoryState.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select><ChevronDown aria-hidden="true" /></label>
        <label className="catalog-select"><span className="sr-only">Filter by stock status</span><select value={stockFilter} onChange={(event) => setStockFilter(event.target.value)}>
          <option value="all">All Status</option><option value="active">In Stock</option><option value="low">Low Stock</option><option value="out">Out of Stock</option>
        </select><ChevronDown aria-hidden="true" /></label>
      </div>
      {!result && <div className="catalog-loading" role="status"><LoaderCircle aria-hidden="true" />Loading products…</div>}
      {result?.status === 'error' && (
        <div className="catalog-error-panel"><p className="catalog-error" role="alert">{result.message}</p><button className="catalog-secondary" type="button" onClick={refreshProducts}>Retry loading products</button></div>
      )}
      {result?.status === 'ready' && (
        <>
          {visibleProducts.length === 0 ? (
            <div className="catalog-empty" role="status"><div className="catalog-empty-icon"><Package aria-hidden="true" /></div><h2>{result.products.length === 0 ? 'No products found' : 'No matching products'}</h2><p>{result.products.length === 0 ? (listRequest.term ? 'Try another search term.' : 'Add your first product to get your catalog started.') : 'Try changing your filters to see more products.'}</p>
              {result.products.length === 0 && !listRequest.term && <button type="button" className="catalog-primary" onClick={() => setFormOpen(true)}><Plus aria-hidden="true" /> Add Product</button>}
            </div>
          ) : (
            <div className="catalog-table-wrap">
              <table aria-label="Saved products">
                <thead>
                  <tr>
                    <th scope="col">#</th><th scope="col">Image</th><th scope="col">Product Name</th><th scope="col">Category</th><th scope="col">Price</th><th scope="col">Stock</th><th scope="col">Status</th><th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProducts.map((product, index) => (
                    <tr key={product.id}>
                      <td className="catalog-index">{index + 1}</td>
                      <td><span className="catalog-product-icon"><Image aria-hidden="true" /></span></td>
                      <th scope="row"><span className="catalog-product-name">{product.name}</span><span className="catalog-sku">SKU: {product.sku}{product.barcode ? ` · ${product.barcode}` : ''}</span></th>
                      <td>{categoryNames.get(product.category_id) ?? (categoryState.status === 'loading' ? 'Loading…' : 'Unavailable')}</td>
                      <td className="catalog-price">${Number(product.selling_price).toFixed(2)}</td>
                      <td className={product.quantity <= product.minimum_stock_level ? 'catalog-stock-low' : ''}>{product.quantity}</td>
                      <td><span className={'catalog-status ' + (product.quantity <= 0 ? 'is-out' : product.quantity <= product.minimum_stock_level ? 'is-low' : 'is-active')}>{product.quantity <= 0 ? <><AlertTriangle aria-hidden="true" />Out of Stock</> : product.quantity <= product.minimum_stock_level ? <><AlertTriangle aria-hidden="true" />Low Stock</> : <><Check aria-hidden="true" />Active</>}</span></td>
                      <td className="catalog-actions">
                        <button
                          className="catalog-icon-button edit"
                          type="button"
                          aria-label={`Edit ${product.name} (${product.sku})`}
                          disabled={savingProduct || deletingProductId !== null || editing?.id === product.id || categoryState.status !== 'ready'}
                          onClick={() => {
                            setSuccess('')
                            setEditing(product)
                            setFormOpen(true)
                          }}
                        ><Pencil aria-hidden="true" /></button>
                        <button className="catalog-icon-button delete" type="button" aria-label={`Delete ${product.name} (${product.sku})`}
                          disabled={savingProduct || deletingProductId !== null}
                          onClick={() => { void deleteProduct(product) }}>
                          {deletingProductId === product.id ? <LoaderCircle aria-hidden="true" className="spinning" /> : <Trash2 aria-hidden="true" />}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="catalog-table-footer">Showing {visibleProducts.length} of {result.products.length} products</div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
