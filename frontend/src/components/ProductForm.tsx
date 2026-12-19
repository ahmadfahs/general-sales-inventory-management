import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Category } from '../services/categories'
import SelectMenu from './ui/SelectMenu'
import { CatalogApiError } from '../services/catalogRequest'
import type { Product, ProductInput } from '../services/products'
import { resolveProductCategory } from './productCategorySelection'

interface ProductFormProps {
  categories: Pick<Category, 'id' | 'name'>[]
  product?: Product
  onSave: (input: ProductInput) => Promise<void>
  onCancel?: () => void
}

const fields = [
  { name: 'name', label: 'Product name', inputMode: 'text', maxLength: 255 },
  { name: 'sku', label: 'SKU', inputMode: 'text', maxLength: 255 },
  { name: 'barcode', label: 'Barcode (optional)', inputMode: 'text', maxLength: 255 },
  { name: 'cost_price', label: 'Cost price', inputMode: 'decimal' },
  { name: 'selling_price', label: 'Selling price', inputMode: 'decimal' },
  { name: 'minimum_stock_level', label: 'Minimum stock level', inputMode: 'numeric' },
] as const

const priceFormat = /^[0-9]{1,10}(?:\.[0-9]{1,2})?$/

/** Share one set of fields and validation between creating and editing a product. */
export default function ProductForm({ categories, product, onSave, onCancel }: ProductFormProps) {
  const id = useId()
  const nameInput = useRef<HTMLInputElement>(null)
  const pending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [requestError, setRequestError] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<number | ''>(product?.category_id ?? '')
  // A missing option must leave the placeholder selected rather than select another category.
  const categoryId = resolveProductCategory(categories, selectedCategory)
  const categoryUnavailable = product && selectedCategory !== '' && categoryId === ''

  useEffect(() => {
    if (product) nameInput.current?.focus()
  }, [product])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return

    const form = event.currentTarget
    const data = new FormData(form)
    const value = (name: string) => String(data.get(name) ?? '').trim()
    const name = value('name')
    const sku = value('sku')
    const barcode = value('barcode')
    const costPrice = value('cost_price')
    const sellingPrice = value('selling_price')
    const minimum = value('minimum_stock_level')
    const minimumStockLevel = Number(minimum)
    const invalid: Record<string, string> = {}

    if (!name) invalid.name = 'Enter a product name.'
    if (!sku) invalid.sku = 'Enter a SKU.'
    if (categoryId === '') {
      invalid.category_id = 'Select an existing category.'
    }
    if (!priceFormat.test(costPrice)) {
      invalid.cost_price = 'Enter a non-negative cost price up to 9999999999.99 with at most two decimal places.'
    }
    if (!priceFormat.test(sellingPrice)) {
      invalid.selling_price = 'Enter a non-negative selling price up to 9999999999.99 with at most two decimal places.'
    }
    if (!/^[0-9]+$/.test(minimum) || minimumStockLevel > 4294967295) {
      invalid.minimum_stock_level = 'Enter a whole number from 0 to 4294967295.'
    }

    setErrors(invalid)
    setRequestError('')
    if (categoryId === '' || Object.keys(invalid).length) return

    pending.current = true
    setSaving(true)
    try {
      await onSave({
        name,
        category_id: categoryId,
        sku,
        barcode: barcode || undefined,
        cost_price: costPrice,
        selling_price: sellingPrice,
        minimum_stock_level: minimumStockLevel,
      })
      if (!product) {
        form.reset()
        setSelectedCategory('')
      }
    } catch (error) {
      if (error instanceof CatalogApiError && Object.keys(error.errors).length) {
        setErrors(Object.fromEntries(Object.entries(error.errors).map(([field, messages]) => [field, messages[0]])))
        setRequestError('Review the highlighted fields and try again.')
      } else {
        setRequestError(error instanceof CatalogApiError ? error.message : 'Could not save the product. Please try again.')
      }
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  function fieldProps(name: string) {
    return {
      id: `${id}-${name}`,
      name,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined,
      onChange: () => {
        setErrors((current) => ({ ...current, [name]: undefined }))
        setRequestError('')
      },
    }
  }

  function fieldError(name: string) {
    return errors[name] && <span id={`${id}-${name}-error`} className="product-error">{errors[name]}</span>
  }

  const categoryProps = fieldProps('category_id')

  return (
    <form className="product-form" onSubmit={submit} noValidate aria-busy={saving}>
      <fieldset disabled={saving || (!product && categories.length === 0)}>
        <legend>{product ? `Edit product: ${product.name}` : 'Add product'}</legend>
        <div className="product-fields">
          <label>
            Category
            <SelectMenu
              id={categoryProps.id}
              name={categoryProps.name}
              label="Category"
              value={categoryId === '' ? '' : String(categoryId)}
              placeholder="Select a category"
              required
              invalid={Boolean(categoryUnavailable) || categoryProps['aria-invalid']}
              describedBy={categoryUnavailable ? `${id}-category-unavailable` : categoryProps['aria-describedby']}
              searchable
              options={categories.map((category) => ({ value: String(category.id), label: category.name }))}
              onChange={(value) => {
                setSelectedCategory(value ? Number(value) : '')
                categoryProps.onChange()
              }}
            />
            {categoryUnavailable ? (
              <span id={`${id}-category-unavailable`} className="product-error" role="status">
                The selected category is unavailable. Choose an existing category before saving.
              </span>
            ) : fieldError('category_id')}
          </label>
          {fields.map(({ name, label, inputMode, ...constraints }) => (
            <label key={name}>
              {label}
              <input
                {...fieldProps(name)}
                {...constraints}
                ref={name === 'name' ? nameInput : undefined}
                defaultValue={product?.[name] ?? ''}
                inputMode={inputMode}
                required={name !== 'barcode'}
              />
              {fieldError(name)}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={Boolean(product && categoryId === '')}>
            {saving ? 'Saving…' : product ? 'Save changes' : 'Add product'}
          </button>
          {product && <button type="button" onClick={onCancel}>Cancel</button>}
        </div>
      </fieldset>
      {!product && categories.length === 0 && <p>Create a category before adding a product.</p>}
      {requestError && <p role="alert" className="product-error">{requestError}</p>}
    </form>
  )
}
