import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { CatalogApiError } from '../services/catalogRequest'
import type { Category } from '../services/categories'

interface CategoryFormProps {
  category: Category | null
  saving: boolean
  onSave: (name: string) => Promise<void>
  onCancel: () => void
}

export default function CategoryForm({ category, saving, onSave, onCancel }: CategoryFormProps) {
  const fieldId = useId()
  const [name, setName] = useState(category?.name ?? '')
  const [nameError, setNameError] = useState('')
  const [requestError, setRequestError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setRequestError('')

    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError('A category name is required.')
      return
    }
    if (Array.from(trimmedName).length > 255) {
      setNameError('The category name must not exceed 255 characters.')
      return
    }

    setNameError('')
    try {
      await onSave(trimmedName)
      if (!category) setName('')
    } catch (error) {
      if (error instanceof CatalogApiError && error.errors.name?.length) {
        setNameError(error.errors.name[0])
      } else {
        setRequestError(error instanceof Error ? error.message : 'Could not save the category. Please try again.')
      }
    }
  }

  return (
    <form className="category-form" onSubmit={handleSubmit} noValidate aria-busy={saving}>
      <h2>{category ? 'Edit category' : 'Create category'}</h2>
      <label htmlFor={fieldId}>Category name</label>
      <input
        id={fieldId}
        name="name"
        type="text"
        required
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          setNameError('')
          setRequestError('')
        }}
        disabled={saving}
        aria-invalid={Boolean(nameError)}
        aria-describedby={nameError ? `${fieldId}-error` : undefined}
      />
      {nameError && <p id={`${fieldId}-error`} className="category-error" role="alert">{nameError}</p>}
      {requestError && <p className="category-error" role="alert">{requestError}</p>}
      <div className="category-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : category ? 'Save changes' : 'Create category'}
        </button>
        {category && <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>}
      </div>
    </form>
  )
}
