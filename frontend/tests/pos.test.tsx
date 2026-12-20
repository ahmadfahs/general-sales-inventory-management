import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import type { AxiosResponse } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../src/api/client.ts'
import { SalesApiError } from '../src/services/sales.ts'
import type { Sale, SalesApi } from '../src/services/sales.ts'
import type { Product } from '../src/services/products.ts'
import App from '../src/App.tsx'
import PosPage from '../src/features/pos/PosPage.tsx'

const mouse: Product = {
  id: 1, name: 'Mouse', category_id: 2, sku: 'M-1', barcode: '000123', cost_price: '10.00',
  selling_price: '19.99', minimum_stock_level: 1, quantity: 10,
  created_at: '', updated_at: '', deleted_at: null,
}
const keyboard: Product = {
  ...mouse, id: 2, name: 'Keyboard', sku: 'K-2', barcode: null, selling_price: '42.50', quantity: 8,
}

function renderPos(
  list: (signal?: AbortSignal, search?: string) => Promise<Product[]>,
  checkoutApi?: Pick<SalesApi, 'create'>,
) {
  return render(<MemoryRouter><PosPage productApi={{ list }} checkoutApi={checkoutApi} /></MemoryRouter>)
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
    expect(screen.getByText('Loading product catalog...')).toBeTruthy()
    await waitFor(() => expect(list).toHaveBeenCalledWith(expect.any(AbortSignal), undefined))
    await searchFor('missing')
    expect(screen.getByText('Searching products...')).toBeTruthy()
    await waitFor(() => expect(list).toHaveBeenCalledWith(expect.any(AbortSignal), 'missing'))
    expect(await screen.findByText('No products found for “missing”.')).toBeTruthy()
  })

  it('shows product identification, stock, and selling price from the shared product contract', async () => {
    const list = vi.fn().mockResolvedValue([{ ...mouse, quantity: 0 }])
    renderPos(list)
    await searchFor('000123')
    expect(await screen.findByText('SKU M-1')).toBeTruthy()
    expect(screen.getByText('Stock 0')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add Mouse to cart' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('Out of stock')).toBeTruthy()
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
    expect(screen.getAllByText('39.98').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Increase Mouse quantity' }))
    expect((screen.getByLabelText('Quantity for Mouse') as HTMLInputElement).value).toBe('3')
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Mouse quantity' }))
    expect((screen.getByLabelText('Quantity for Mouse') as HTMLInputElement).value).toBe('2')

    fireEvent.click(screen.getByRole('button', { name: 'Add Keyboard to cart' }))
    expect(screen.getByText('Cart total')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Mouse from cart' }))
    expect(screen.queryByLabelText('Quantity for Mouse')).toBeNull()
    expect(screen.getByLabelText('Quantity for Keyboard')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear cart' }))
    expect(screen.getByText(/Your cart is empty/)).toBeTruthy()
    expect(screen.getAllByText('0.00').length).toBeGreaterThan(0)
  })

  it('keeps invalid quantity drafts out of cart state until a positive whole number is entered', async () => {
    renderPos(vi.fn().mockResolvedValue([mouse]))
    await searchFor('mouse')
    fireEvent.click(await screen.findByRole('button', { name: 'Add Mouse to cart' }))
    const quantity = screen.getByLabelText('Quantity for Mouse') as HTMLInputElement
    fireEvent.change(quantity, { target: { value: '1.5' } })
    expect(screen.getByText('Enter a positive whole number.')).toBeTruthy()
    expect(screen.getByText('Subtotal: 19.99')).toBeTruthy()
    fireEvent.change(quantity, { target: { value: '4' } })
    expect((screen.getByLabelText('Quantity for Mouse') as HTMLInputElement).value).toBe('4')
    expect(screen.getByText('Subtotal: 79.96')).toBeTruthy()
  })

  it('shows request errors and preserves a cart created by an earlier search', async () => {
    const list = vi.fn((_signal?: AbortSignal, term?: string) => term === 'barcode'
      ? Promise.reject(new Error('offline'))
      : Promise.resolve([mouse]))
    renderPos(list)
    await searchFor('mouse')
    fireEvent.click(await screen.findByRole('button', { name: 'Add Mouse to cart' }))
    await searchFor('barcode')
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('Subtotal: 19.99')).toBeTruthy()
    expect(screen.getByLabelText('Quantity for Mouse')).toBeTruthy()
  })
})

describe('POS checkout', () => {
  afterEach(() => cleanup())

  async function addMouse() {
    await searchFor('mouse')
    fireEvent.click(await screen.findByRole('button', { name: 'Add Mouse to cart' }))
  }

  it('offers CASH, CARD, and OTHER payment selection and blocks an empty cart', () => {
    const create = vi.fn()
    renderPos(vi.fn().mockResolvedValue([]), { create })

    expect(screen.getByRole('radio', { name: 'Cash' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Card' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Other' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Complete Sale' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('Add at least one item to complete the sale.')).toBeTruthy()
    expect(create).not.toHaveBeenCalled()
  })

  it('sends only the selected payment method and product IDs with quantities', async () => {
    const create = vi.fn().mockResolvedValue({
      sale_number: 'SALE-PAYLOAD', total_amount: '82.48', payment_method: 'CARD', status: 'COMPLETED',
      items: [
        { product_id: 1, product_name: 'Mouse', quantity: 2, unit_price: '19.99', subtotal: '39.98' },
        { product_id: 2, product_name: 'Keyboard', quantity: 1, unit_price: '42.50', subtotal: '42.50' },
      ],
    } satisfies Sale)
    renderPos(vi.fn().mockResolvedValue([mouse, keyboard]), { create })
    await searchFor('products')
    fireEvent.click(await screen.findByRole('button', { name: 'Add Mouse to cart' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Mouse to cart' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Keyboard to cart' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Card' }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete Sale' }))

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(create).toHaveBeenCalledWith({
      payment_method: 'CARD',
      items: [{ product_id: 1, quantity: 2 }, { product_id: 2, quantity: 1 }],
    }, expect.stringMatching(/^[0-9a-f-]{36}$/i))
    expect(JSON.stringify(create.mock.calls[0][0])).not.toMatch(/price|total/i)
  })

  it('shows loading and prevents duplicate submissions while checkout is pending', async () => {
    let finish!: (sale: Sale) => void
    const create = vi.fn(() => new Promise<Sale>((resolve) => { finish = resolve }))
    renderPos(vi.fn().mockResolvedValue([mouse]), { create })
    await addMouse()
    fireEvent.click(screen.getByRole('radio', { name: 'Cash' }))
    const button = screen.getByRole('button', { name: 'Complete Sale' })
    fireEvent.click(button)
    // The first click begins submission; the button is disabled immediately afterwards.
    fireEvent.click(button)
    expect(create).toHaveBeenCalledTimes(1)
    expect(button.hasAttribute('disabled')).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    finish({
      sale_number: 'SALE-001', total_amount: '19.99', payment_method: 'CASH', status: 'COMPLETED',
      items: [{ product_id: 1, product_name: 'Mouse', quantity: 1, unit_price: '19.99', subtotal: '19.99' }],
    })
    expect(await screen.findByText(/Sale number:/)).toBeTruthy()
  })

  it('shows the saved sale details and clears the cart only after success', async () => {
    const create = vi.fn().mockResolvedValue({
      sale_number: 'SALE-204', total_amount: '20.50', payment_method: 'OTHER', status: 'COMPLETED',
      items: [{ product_id: 1, product_name: 'Mouse', quantity: 1, unit_price: '20.50', subtotal: '20.50' }],
    } satisfies Sale)
    renderPos(vi.fn().mockResolvedValue([mouse]), { create })
    await addMouse()
    fireEvent.click(screen.getByRole('radio', { name: 'Other' }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete Sale' }))

    expect(await screen.findByText('SALE-204')).toBeTruthy()
    expect(screen.getAllByText('20.50').length).toBeGreaterThan(0)
    expect(screen.getByText('Payment method: OTHER')).toBeTruthy()
    expect(screen.getByText(/Your cart is empty/)).toBeTruthy()
  })

  it('preserves the cart and displays validation and insufficient-stock errors', async () => {
    const create = vi.fn().mockRejectedValue(new SalesApiError('validation', 'Insufficient stock', {
      items: ['Mouse: Only 0 units are available.'],
    }))
    renderPos(vi.fn().mockResolvedValue([mouse]), { create })
    await addMouse()
    fireEvent.click(screen.getByRole('radio', { name: 'Cash' }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete Sale' }))

    expect(await screen.findByText('Insufficient stock')).toBeTruthy()
    expect(screen.getByText('Mouse: Only 0 units are available.')).toBeTruthy()
    expect(screen.getByLabelText('Quantity for Mouse')).toBeTruthy()
    expect(screen.getByText('Subtotal: 19.99')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Complete Sale' }).hasAttribute('disabled')).toBe(false)
  })

  it('preserves the cart and reuses the same idempotency key after an uncertain outcome', async () => {
    const savedSale: Sale = {
      sale_number: 'SALE-RETRIED', total_amount: '19.99', payment_method: 'CASH', status: 'COMPLETED',
      items: [{ product_id: 1, product_name: 'Mouse', quantity: 1, unit_price: '19.99', subtotal: '19.99' }],
    }
    const create = vi.fn()
      .mockRejectedValueOnce(new SalesApiError('uncertain', 'The sale may already have been completed. Retry safely.'))
      .mockResolvedValueOnce(savedSale)
    renderPos(vi.fn().mockResolvedValue([mouse]), { create })
    await addMouse()
    fireEvent.click(screen.getByRole('radio', { name: 'Cash' }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete Sale' }))

    expect(await screen.findByText('Checkout result is unconfirmed.')).toBeTruthy()
    expect(screen.getByText(/Retry safely with the same checkout key/)).toBeTruthy()
    expect(screen.getByLabelText('Quantity for Mouse')).toBeTruthy()
    const firstKey = create.mock.calls[0][1]
    fireEvent.click(screen.getByRole('button', { name: 'Retry checkout safely' }))
    expect(await screen.findByText('SALE-RETRIED')).toBeTruthy()
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1][1]).toBe(firstKey)
  })

  it('blocks checkout while a quantity draft is invalid', async () => {
    renderPos(vi.fn().mockResolvedValue([mouse]), { create: vi.fn() })
    await addMouse()
    fireEvent.change(screen.getByLabelText('Quantity for Mouse'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Cash' }))
    expect(screen.getByRole('button', { name: 'Complete Sale' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('Correct the invalid cart quantity before checkout.')).toBeTruthy()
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
