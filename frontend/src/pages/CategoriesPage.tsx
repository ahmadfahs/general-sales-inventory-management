import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Check, ChevronDown, LoaderCircle, Package, Pencil, Plus, Search, Tags, Trash2, X } from 'lucide-react'
import CategoryForm from '../components/CategoryForm'
import type { AuthenticatedOutlet } from '../components/layout/AuthenticatedLayout'
import { categoriesApi } from '../services/categories'
import type { CategoriesApi, Category } from '../services/categories'
import { CatalogApiError } from '../services/catalogRequest'
import { productsApi } from '../services/products'
import type { Product, ProductsApi } from '../services/products'
import './CategoriesPage.css'

interface CategoriesPageProps {
  api?: CategoriesApi
  productApi?: Pick<ProductsApi, 'list'>
}

type LoadState<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: T[] }

/** Manage categories and let staff inspect the products filed under each one. */
export default function CategoriesPage({ api = categoriesApi, productApi = productsApi }: CategoriesPageProps) {
  const expire = useOutletContext<AuthenticatedOutlet | null>()?.expire
  const [categoriesState, setCategoriesState] = useState<LoadState<Category>>({ status: 'loading' })
  const [productsState, setProductsState] = useState<LoadState<Product>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [productAttempt, setProductAttempt] = useState(0)
  const [editing, setEditing] = useState<Category | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set())
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.list(controller.signal).then(data => {
      if (!controller.signal.aborted) setCategoriesState({ status: 'ready', data })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      if (error instanceof CatalogApiError && error.status === 401 && expire) return expire()
      setCategoriesState({ status: 'error', message: error instanceof Error ? error.message : 'Could not load categories.' })
    })
    return () => controller.abort()
  }, [api, attempt, expire])

  useEffect(() => {
    const controller = new AbortController()
    productApi.list(controller.signal).then(data => {
      if (!controller.signal.aborted) setProductsState({ status: 'ready', data })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      if (error instanceof CatalogApiError && error.status === 401 && expire) return expire()
      setProductsState({ status: 'error', message: error instanceof Error ? error.message : 'Could not load products.' })
    })
    return () => controller.abort()
  }, [productApi, productAttempt, expire])

  const categories = categoriesState.status === 'ready' ? categoriesState.data : []
  const productGroups = useMemo(() => {
    const groups = new Map<number, Product[]>()
    if (productsState.status === 'ready') {
      for (const product of productsState.data) groups.set(product.category_id, [...(groups.get(product.category_id) ?? []), product])
    }
    return groups
  }, [productsState])
  const filteredCategories = categories.filter(category => category.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))

  async function saveCategory(name: string) {
    setSaving(true); setSuccess(''); setDeleteError('')
    try {
      if (editing) {
        const updated = await api.update(editing.id, name)
        setCategoriesState(state => state.status === 'ready' ? { status: 'ready', data: state.data.map(category => category.id === updated.id ? updated : category) } : state)
        setEditing(null); setFormOpen(false); setSuccess('Category updated successfully.')
      } else {
        const created = await api.create(name)
        setCategoriesState(state => state.status === 'ready' ? { status: 'ready', data: [...state.data, created] } : state)
        setFormOpen(false); setSuccess('Category created successfully.')
      }
    } catch (error) {
      if (error instanceof CatalogApiError && error.status === 401) expire?.()
      throw error
    } finally { setSaving(false) }
  }

  async function deleteCategory(category: Category) {
    if (deletingId !== null || !window.confirm(`Delete the empty category “${category.name}”?`)) return
    setDeletingId(category.id); setDeleteError(''); setSuccess('')
    try {
      await api.delete(category.id)
      setCategoriesState(state => state.status === 'ready' ? { status: 'ready', data: state.data.filter(item => item.id !== category.id) } : state)
      setSuccess(`${category.name} was deleted.`)
      if (editing?.id === category.id) { setEditing(null); setFormOpen(false) }
    } catch (error) {
      if (error instanceof CatalogApiError && error.status === 401) expire?.()
      setDeleteError(error instanceof Error ? error.message : 'Could not delete the category. Please try again.')
    } finally { setDeletingId(null) }
  }

  function toggleProducts(id: number) {
    setExpanded(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }

  return (
    <section className="categories-page" aria-label="Product categories">
      <header className="categories-heading">
        <div><p className="categories-eyebrow">CATALOG MANAGEMENT</p><h1>Categories</h1><p className="categories-subtitle">Manage product categories and see what belongs to each one.</p></div>
        <button type="button" className="categories-primary" onClick={() => { setEditing(null); setFormOpen(open => !open); setSuccess('') }} aria-expanded={formOpen && !editing}>
          {formOpen && !editing ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}{formOpen && !editing ? 'Close form' : 'Add Category'}
        </button>
      </header>

      <div className="categories-overview">
        <span className="categories-overview-icon"><Tags aria-hidden="true" /></span>
        <div><span className="categories-overview-label">Total categories</span><strong>{categoriesState.status === 'ready' ? categories.length : '—'}</strong></div>
      </div>

      {success && <p role="status" className="categories-success"><Check aria-hidden="true" />{success}</p>}
      {deleteError && <p className="categories-error" role="alert">{deleteError}</p>}
      {formOpen && categoriesState.status === 'ready' && <div className="categories-form-card"><div className="categories-form-heading"><div><p className="categories-eyebrow">CATEGORY DETAILS</p><h2>{editing ? 'Edit category' : 'Create a category'}</h2></div>{editing && <button className="categories-icon-button" type="button" aria-label="Cancel editing" onClick={() => setEditing(null)}><X aria-hidden="true" /></button>}</div><CategoryForm key={editing?.id ?? 'create'} category={editing} saving={saving} onSave={saveCategory} onCancel={() => { setEditing(null); setFormOpen(false) }} /></div>}

      {categoriesState.status === 'loading' && <div className="categories-loading" role="status"><LoaderCircle aria-hidden="true" />Loading categories…</div>}
      {categoriesState.status === 'error' && <div className="categories-error-panel"><p className="categories-error" role="alert">{categoriesState.message}</p><button type="button" className="categories-secondary" onClick={() => { setCategoriesState({ status: 'loading' }); setAttempt(value => value + 1) }}>Retry loading categories</button></div>}

      {categoriesState.status === 'ready' && <>
        <div className="categories-toolbar">
          <div><h2>All categories</h2><p>{categories.length} {categories.length === 1 ? 'category' : 'categories'} in your catalog</p></div>
          <label className="categories-search"><Search aria-hidden="true" /><span className="sr-only">Search categories</span><input type="search" placeholder="Search categories…" value={search} onChange={event => setSearch(event.target.value)} />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><X aria-hidden="true" /></button>}</label>
        </div>
        {categories.length === 0 ? <div className="categories-empty"><span className="categories-empty-icon"><Tags aria-hidden="true" /></span><h2>No categories yet</h2><p>Create your first category to organize your products.</p><button className="categories-primary" type="button" onClick={() => setFormOpen(true)}><Plus aria-hidden="true" />Add Category</button></div>
          : filteredCategories.length === 0 ? <div className="categories-empty compact" role="status"><h2>No matching categories</h2><p>Try another search term.</p></div>
            : <div className="categories-table-wrap"><table><caption className="sr-only">Product categories and their products</caption><thead><tr><th scope="col">#</th><th scope="col">Category name</th><th scope="col">Products count</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>
              {filteredCategories.map((category, index) => {
                const products = productGroups.get(category.id) ?? []
                const isExpanded = expanded.has(category.id)
                return <CategoryRows key={category.id} category={category} index={index + 1} products={products} productsLoading={productsState.status === 'loading'} productsError={productsState.status === 'error'} productError={productsState.status === 'error' ? productsState.message : ''} isExpanded={isExpanded} saving={saving} deleting={deletingId !== null} deletingThis={deletingId === category.id} onToggle={() => toggleProducts(category.id)} onEdit={() => { setEditing(category); setFormOpen(true); setSuccess('') }} onDelete={() => { void deleteCategory(category) }} onRetryProducts={() => { setProductsState({ status: 'loading' }); setProductAttempt(value => value + 1) }} />
              })}
            </tbody></table><div className="categories-table-footer">Showing {filteredCategories.length} of {categories.length} categories</div></div>}
      </>}
    </section>
  )
}

function CategoryRows({ category, index, products, productsLoading, productsError, productError, isExpanded, saving, deleting, deletingThis, onToggle, onEdit, onDelete, onRetryProducts }: {
  category: Category; index: number; products: Product[]; productsLoading: boolean; productsError: boolean; productError: string; isExpanded: boolean; saving: boolean; deleting: boolean; deletingThis: boolean; onToggle: () => void; onEdit: () => void; onDelete: () => void; onRetryProducts: () => void
}) {
  const panelId = `category-products-${category.id}`
  return <>
    <tr>
      <td className="categories-index">{index}</td>
      <th scope="row"><div className="categories-name-cell"><span className="categories-tag-icon"><Tags aria-hidden="true" /></span><span><span className="categories-name">{category.name}</span><span className="categories-meta">Product category</span></span></div></th>
      <td><button type="button" className="categories-count-button" aria-expanded={isExpanded} aria-controls={panelId} onClick={onToggle}><Package aria-hidden="true" /><strong>{productsLoading ? '…' : products.length}</strong><span>{products.length === 1 ? 'product' : 'products'}</span><ChevronDown aria-hidden="true" className={isExpanded ? 'is-open' : ''} /></button></td>
      <td><span className="categories-status"><Check aria-hidden="true" />Active</span></td>
      <td><div className="categories-actions"><button type="button" className="categories-icon-button edit" disabled={saving || deleting} aria-label={`Edit ${category.name}`} onClick={onEdit}><Pencil aria-hidden="true" /></button><button type="button" className="categories-icon-button delete" disabled={saving || deleting} aria-label={`Delete ${category.name}`} onClick={onDelete}>{deletingThis ? <LoaderCircle className="spinning" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}</button></div></td>
    </tr>
    {isExpanded && <tr className="categories-products-row"><td colSpan={5}><section id={panelId} className="categories-products-panel" aria-label={`${category.name} products`}><div className="categories-products-heading"><div><h3>Products in {category.name}</h3><span>{productsLoading ? 'Loading products…' : productsError ? 'Products unavailable' : `${products.length} ${products.length === 1 ? 'product' : 'products'}`}</span></div><button type="button" className="categories-collapse" onClick={onToggle} aria-label={`Collapse ${category.name} products`}><X aria-hidden="true" /></button></div>{productsLoading ? <p className="categories-product-message" role="status"><LoaderCircle aria-hidden="true" />Loading products…</p> : productsError ? <div className="categories-product-message is-error"><p role="alert">{productError}</p><button type="button" className="categories-secondary" onClick={onRetryProducts}>Retry</button></div> : products.length === 0 ? <p className="categories-product-message">No products have been added to this category yet.</p> : <ul className="categories-product-list">{products.map(product => <li key={product.id}><span className="categories-product-icon"><Package aria-hidden="true" /></span><span className="categories-product-detail"><strong>{product.name}</strong><small>SKU: {product.sku}</small></span><span className="categories-product-stock">{product.quantity} in stock</span><strong className="categories-product-price">${Number(product.selling_price).toFixed(2)}</strong></li>)}</ul>}</section></td></tr>}
  </>
}
