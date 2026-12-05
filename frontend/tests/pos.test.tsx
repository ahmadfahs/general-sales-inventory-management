import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import type { AxiosResponse } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../src/api/client.ts'
import type { Product } from '../src/services/products.ts'
import App from '../src/App.tsx'
import PosPage from '../src/features/pos/PosPage.tsx'

const mouse: Product = {
  id: 1, name: 'Mouse', category_id: 2, sku: 'M-1', barcode: '000123', cost_price: '10.00',
  selling_price: '19.99', minimum_stock_level: 1, quantity: 0,
  created_at: '', updated_at: '', deleted_at: null,
}
const keyboard: Product = {
  ...mouse, id: 2, name: 'Keyboard', sku: 'K-2', barcode: null, selling_price: '42.50', quantity: 8,
}

function renderPos(list: (signal?: AbortSignal, search?: string) => Promise<Product[]>) {
  return render(<MemoryRouter><PosPage productApi={{ list }} /></MemoryRouter>)
}

async function searchFor(term: string) {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search by name, SKU, or barcode' }), {
    target: { value: term },
  })
}

describe('POS search and cart', () => {
  afterEach(() => cleanup())

  it('shows the empty search prompt, loading, and no-results states', async () => {
    const list = vi.fn().mockResolvedValue([])
    renderPos(list)
    expect(screen.getByText(/Enter a product name/)).toBeTruthy()
    await searchFor('missing')
    expect(screen.getByText('Searching products…')).toBeTruthy()
    await waitFor(() => expect(list).toHaveBeenCalledWith(expect.any(AbortSignal), 'missing'))
    expect(await screen.findByText('No products found for “missing”.')).toBeTruthy()
  })

  it('shows product identification, stock, and selling price from the shared product contract', async () => {
    const list = vi.fn().mockResolvedValue([mouse])
    renderPos(list)
    await searchFor('000123')
    expect(await screen.findByText('SKU: M-1 · Barcode: 000123')).toBeTruthy()
    expect(screen.getByText('Price: 19.99 · Available: 0')).toBeTruthy()
  })

  it('rejects overlong search input without making a request', async () => {
    const list = vi.fn().mockResolvedValue([])
    renderPos(list)
    await searchFor('x'.repeat(256))
    expect(screen.getByRole('alert').textContent).toContain('255 characters or fewer')
    expect(list).not.toHaveBeenCalled()
  })

  it('cancels an obsolete search and ignores its late response', async () => {
    const pending: Array<{ signal?: AbortSignal; resolve: (products: Product[]) => void }> = []
    const list = vi.fn((signal?: AbortSignal) => new Promise<Product[]>((resolve) => pending.push({ signal, resolve })))
    renderPos(list)
    await searchFor('mouse')
    await waitFor(() => expect(pending).toHaveLength(1))
    await searchFor('keyboard')
    await waitFor(() => expect(pending).toHaveLength(2))
    expect(pending[0].signal?.aborted).toBe(true)
    pending[1].resolve([keyboard])
    expect(await screen.findByText('Keyboard')).toBeTruthy()
    pending[0].resolve([mouse])
    await waitFor(() => expect(screen.queryByText('Mouse')).toBeNull())
  })

  it('adds duplicate products to one line and manages quantities and cart lines', async () => {
    const list = vi.fn().mockResolvedValue([mouse, keyboard])
    renderPos(list)
    await searchFor('product')
    const addMouse = await screen.findByRole('button', { name: 'Add Mouse to cart' })
    fireEvent.click(addMouse)
    fireEvent.click(addMouse)
    const mouseQuantity = screen.getByLabelText('Quantity for Mouse') as HTMLInputElement
    expect(mouseQuantity.value).toBe('2')
    expect(screen.getByText('Subtotal: 39.98')).toBeTruthy()
    expect(screen.getByText('39.98')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Increase Mouse quantity' }))
    expect((screen.getByLabelText('Quantity for Mouse') as HTMLInputElement).value).toBe('3')
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Mouse quantity' }))
    expect((screen.getByLabelText('Quantity for Mouse') as HTMLInputElement).value).toBe('2')

    fireEvent.click(screen.getByRole('button', { name: 'Add Keyboard to cart' }))
    expect(screen.getByText('Preview total')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Mouse from cart' }))
    expect(screen.queryByLabelText('Quantity for Mouse')).toBeNull()
    expect(screen.getByLabelText('Quantity for Keyboard')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear cart' }))
    expect(screen.getByText('Your cart is empty.')).toBeTruthy()
    expect(screen.getByText('0.00')).toBeTruthy()
  })

  it('keeps invalid quantity drafts out of cart state until a positive whole number is entered', async () => {
    renderPos(vi.fn().mockResolvedValue([mouse]))
    await searchFor('mouse')
    fireEvent.click(await screen.findByRole('button', { name: 'Add Mouse to cart' }))
    const quantity = screen.getByLabelText('Quantity for Mouse') as HTMLInputElement
    fireEvent.change(quantity, { target: { value: '1.5' } })
    expect(screen.getByRole('alert').textContent).toContain('positive whole number')
    expect(screen.getByText('Subtotal: 19.99')).toBeTruthy()
    fireEvent.change(quantity, { target: { value: '4' } })
    expect((screen.getByLabelText('Quantity for Mouse') as HTMLInputElement).value).toBe('4')
    expect(screen.getByText('Subtotal: 79.96')).toBeTruthy()
  })

  it('shows request errors and preserves a cart created by an earlier search', async () => {
    const list = vi.fn()
      .mockResolvedValueOnce([mouse])
      .mockRejectedValueOnce(new Error('offline'))
    renderPos(list)
    await searchFor('mouse')
    fireEvent.click(await screen.findByRole('button', { name: 'Add Mouse to cart' }))
    await searchFor('barcode')
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('Subtotal: 19.99')).toBeTruthy()
    expect(screen.getByLabelText('Quantity for Mouse')).toBeTruthy()
  })
})

describe('authenticated POS route', () => {
  const previousAdapter = api.defaults.adapter
  const user = { id: 1, name: 'Employee', email: 'employee@example.test', is_owner: false, is_active: true }

  beforeEach(() => {
    window.history.replaceState({}, '', '/pos')
  })

  afterEach(() => {
    cleanup()
    api.defaults.adapter = previousAdapter
  })

  function adapterFor(status: 200 | 401) {
    api.defaults.adapter = async (config) => {
      if (config.url === '/api/user') {
        const response: AxiosResponse = {
          data: status === 200 ? user : { message: 'Unauthenticated.' }, status,
          statusText: status === 200 ? 'OK' : 'Unauthorized', headers: {}, config,
        }
        if (status === 401) throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response)
        return response
      }
      if (config.url === '/api/products') {
        return { data: { message: 'Products retrieved.', data: [] }, status: 200, statusText: 'OK', headers: {}, config }
      }
      throw new Error(`Unexpected request: ${config.url}`)
    }
  }

  it('lets authenticated employees open /pos directly and shows POS navigation', async () => {
    adapterFor(200)
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Point of sale' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'POS' })).toBeTruthy()
  })

  it('redirects a guest who opens /pos to login', async () => {
    adapterFor(401)
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Sign in to your account' })).toBeTruthy()
  })
})
