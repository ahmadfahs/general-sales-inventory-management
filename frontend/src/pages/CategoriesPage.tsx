import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import CategoryForm from '../components/CategoryForm'
import type { AuthenticatedOutlet } from '../components/layout/AuthenticatedLayout'
import { categoriesApi } from '../services/categories'
import type { CategoriesApi, Category } from '../services/categories'
import { CatalogApiError } from '../services/catalogRequest'
import './CategoriesPage.css'

interface CategoriesPageProps {
  api?: CategoriesApi
}

/** Manage category names while the parent route owns session checks and sign-in navigation. */
export default function CategoriesPage({ api = categoriesApi }: CategoriesPageProps) {
  const expire = useOutletContext<AuthenticatedOutlet | null>()?.expire
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [editing, setEditing] = useState<Category | null>(null)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const [deletingCategoryId, setDeletingCategoryId] = useState<number | null>(null)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    api.list(controller.signal).then((data) => {
      if (active) {
        setCategories(data)
        setLoading(false)
      }
    }).catch((error: unknown) => {
      if (active) {
        if (error instanceof CatalogApiError && error.status === 401 && expire) {
          expire()
          return
        }
        setLoadError(error instanceof Error ? error.message : 'Could not load categories.')
        setLoading(false)
      }
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [api, expire, retry])

  async function saveCategory(name: string) {
    setSaving(true)
    setSuccess('')
    try {
      if (editing) {
        const updated = await api.update(editing.id, name)
        setCategories((current) => current.map((category) => category.id === updated.id ? updated : category))
        setEditing(null)
        setSuccess('Category updated successfully.')
      } else {
        const created = await api.create(name)
        setCategories((current) => [...current, created])
        setSuccess('Category created successfully.')
      }
    } catch (error) {
      if (error instanceof CatalogApiError && error.status === 401) expire?.()
      throw error
    } finally {
      setSaving(false)
    }
  }

  async function deleteCategory(category: Category) {
    if (deletingCategoryId !== null || !window.confirm(`Delete the empty category “${category.name}”?`)) return
    setDeletingCategoryId(category.id)
    setDeleteError('')
    setSuccess('')
    try {
      await api.delete(category.id)
      setCategories((current) => current.filter(({ id }) => id !== category.id))
      setSuccess(`${category.name} was deleted.`)
      if (editing?.id === category.id) setEditing(null)
    } catch (error) {
      if (error instanceof CatalogApiError && error.status === 401) expire?.()
      setDeleteError(error instanceof Error ? error.message : 'Could not delete the category. Please try again.')
    } finally {
      setDeletingCategoryId(null)
    }
  }

  return (
    <section className="categories-page" aria-label="Product categories">
      <h1>Categories</h1>
      <p>Create and edit categories to organize your products.</p>
      <p role="status" className="category-success">{success}</p>
      {deleteError && <p className="category-error" role="alert">{deleteError}</p>}
      {loading ? <p role="status">Loading categories…</p> : loadError ? (
        <div>
          <p className="category-error" role="alert">{loadError}</p>
          <button type="button" onClick={() => {
            setLoadError('')
            setLoading(true)
            setRetry((value) => value + 1)
          }}>Retry</button>
        </div>
      ) : (
        <>
          <CategoryForm
            key={editing?.id ?? 'create'}
            category={editing}
            saving={saving}
            onSave={saveCategory}
            onCancel={() => setEditing(null)}
          />
          <h2>Existing categories</h2>
          {categories.length === 0 ? <p>No categories yet. Create your first category above.</p> : (
            <table>
              <caption className="category-sr-only">Existing product categories and actions</caption>
              <thead><tr><th scope="col">Name</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.id}>
                    <th scope="row">{category.name}</th>
                    <td><button
                      type="button"
                      disabled={saving || deletingCategoryId !== null}
                      aria-label={`Edit ${category.name}`}
                      onClick={() => {
                        setEditing(category)
                        setSuccess('')
                      }}
                    >Edit</button>{' '}<button type="button"
                      disabled={saving || deletingCategoryId !== null}
                      aria-label={`Delete ${category.name}`}
                      onClick={() => { void deleteCategory(category) }}>
                      {deletingCategoryId === category.id ? 'Deleting…' : 'Delete'}
                    </button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  )
}
