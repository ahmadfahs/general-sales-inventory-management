import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import CategoriesPage from '../src/pages/CategoriesPage.tsx'
import CatalogPage from '../src/pages/CatalogPage.tsx'
import { CatalogApiError } from '../src/services/catalogRequest.ts'
import type { Category, CategoriesApi } from '../src/services/categories.ts'
import type { Product, ProductsApi } from '../src/services/products.ts'

const category: Category = {
  id: 7, name: 'Accessories', description: null, created_at: '', updated_at: '',
}
const product: Product = {
  id: 8, name: 'Mouse', category_id: category.id, sku: 'M-1', barcode: null,
  cost_price: '10.00', selling_price: '20.00', minimum_stock_level: 2, quantity: 4,
  description: null, created_at: '', updated_at: '', deleted_at: null,
}

function renderCategories(api: CategoriesApi) {
  return render(<MemoryRouter><CategoriesPage api={api} /></MemoryRouter>)
}

function renderCatalog(api: ProductsApi) {
  return render(<MemoryRouter><CatalogPage api={api} categoryApi={{ list: vi.fn().mockResolvedValue([category]) }} /></MemoryRouter>)
}

describe('catalog deletion controls', () => {
  afterEach(() => cleanup())

  it('does not delete a category when the user cancels confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    const api: CategoriesApi = {
      list: vi.fn().mockResolvedValue([category]), create: vi.fn(), update: vi.fn(), delete: vi.fn(),
    }
    renderCategories(api)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Accessories' }))

    expect(api.delete).not.toHaveBeenCalled()
    expect(screen.getByRole('row', { name: /Accessories/ })).toBeTruthy()
  })

  it('removes a category from the list after successful confirmed deletion', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const api: CategoriesApi = {
      list: vi.fn().mockResolvedValue([category]), create: vi.fn(), update: vi.fn(), delete: vi.fn().mockResolvedValue(undefined),
    }
    renderCategories(api)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Accessories' }))

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith(category.id))
    expect(await screen.findByText('Accessories was deleted.')).toBeTruthy()
    expect(screen.queryByRole('row', { name: /Accessories/ })).toBeNull()
  })

  it('shows the backend explanation when category deletion is blocked', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const api: CategoriesApi = {
      list: vi.fn().mockResolvedValue([category]), create: vi.fn(), update: vi.fn(),
      delete: vi.fn().mockRejectedValue(new CatalogApiError('Reassign products first.', 409)),
    }
    renderCategories(api)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete Accessories' }))

    expect((await screen.findByRole('alert')).textContent).toContain('Reassign products first.')
    expect(screen.getByRole('row', { name: /Accessories/ })).toBeTruthy()
  })

  it('confirms product deletion, refreshes the current list, and prevents repeated clicks', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    let finishDeletion: (() => void) | undefined
    const api: ProductsApi = {
      list: vi.fn().mockResolvedValue([product]), create: vi.fn(), update: vi.fn(),
      delete: vi.fn(() => new Promise<void>((resolve) => { finishDeletion = resolve })),
    }
    renderCatalog(api)

    const button = await screen.findByRole('button', { name: 'Delete Mouse (M-1)' })
    fireEvent.click(button)
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(true))
    expect(api.delete).toHaveBeenCalledTimes(1)
    finishDeletion?.()
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
  })
})
