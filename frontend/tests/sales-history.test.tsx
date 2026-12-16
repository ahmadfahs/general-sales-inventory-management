import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import type { AxiosResponse } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { api } from '../src/api/client.ts'
import App from '../src/App.tsx'
import type { AuthenticatedOutlet } from '../src/components/layout/AuthenticatedLayout.tsx'
import SaleDetailsPage from '../src/features/sales/SaleDetailsPage.tsx'
import SalesHistoryPage from '../src/features/sales/SalesHistoryPage.tsx'
import { httpSalesHistoryApi, SalesHistoryApiError } from '../src/services/sales.ts'
import type { CompletedSale, SaleHistoryPage, SalesHistoryApi } from '../src/services/sales.ts'

const sale: CompletedSale = {
  id: 91,
  sale_number: 'SALE-091',
  transaction_date: '2026-12-01T10:30:00+02:00',
  total_amount: '15.00',
  payment_method: 'CARD',
  status: 'COMPLETED',
  items: [{ product_id: 20, product_name: 'Archived lamp', quantity: 2, unit_price: '7.50', subtotal: '15.00' }],
}

const oneSalePage: SaleHistoryPage = {
  data: [sale],
  meta: { current_page: 1, last_page: 1, per_page: 5, total: 1 },
}

const outletContext: AuthenticatedOutlet = {
  user: { id: 1, name: 'Test User', email: 'test@example.test', is_owner: false, is_active: true },
  expire: vi.fn(),
}

function renderSales(route: string, apiClient: SalesHistoryApi) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route element={<Outlet context={outletContext} />}>
          <Route path="/sales/history" element={<SalesHistoryPage apiClient={apiClient} />} />
          <Route path="/sales/:id" element={<SaleDetailsPage apiClient={apiClient} />} />
        </Route>
        <Route path="/login" element={<p>Sign in to your account</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('sales history screens', () => {
  afterEach(() => cleanup())

  it('paginates completed sales and opens the original sale details', async () => {
    const secondPageSale = { ...sale, id: 90, sale_number: 'SALE-090' }
    const apiClient: SalesHistoryApi = {
      list: vi.fn(async (page) => page === 1
        ? { ...oneSalePage, meta: { current_page: 1, last_page: 2, per_page: 1, total: 2 } }
        : { data: [secondPageSale], meta: { current_page: 2, last_page: 2, per_page: 1, total: 2 } }),
      getById: vi.fn(async (id) => id === 90 ? secondPageSale : sale),
    }
    renderSales('/sales/history', apiClient)

    expect(await screen.findByText('SALE-091')).toBeTruthy()
    expect(screen.getByText('15.00')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('SALE-090')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'View details' }))

    expect(await screen.findByRole('heading', { name: 'Sale details' })).toBeTruthy()
    expect(screen.getByText('Original unit price')).toBeTruthy()
    expect(screen.getByText('Archived lamp')).toBeTruthy()
    expect(screen.getByText('7.50')).toBeTruthy()
    expect(screen.getAllByText('15.00')).toHaveLength(2)
    expect(apiClient.getById).toHaveBeenCalledWith(90, expect.any(AbortSignal))
  })

  it('loads a details page opened directly and displays the saved historical item name and price', async () => {
    const apiClient: SalesHistoryApi = { list: vi.fn(), getById: vi.fn().mockResolvedValue(sale) }
    renderSales('/sales/91', apiClient)

    expect(await screen.findByText('SALE-091')).toBeTruthy()
    expect(screen.getByText('Archived lamp')).toBeTruthy()
    expect(screen.getByText('7.50')).toBeTruthy()
    expect(screen.getByText('COMPLETED')).toBeTruthy()
    expect(apiClient.list).not.toHaveBeenCalled()
  })

  it('shows the empty-history state and a retryable API error', async () => {
    const emptyApi: SalesHistoryApi = {
      list: vi.fn().mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, per_page: 5, total: 0 } }),
      getById: vi.fn(),
    }
    const { unmount } = renderSales('/sales/history', emptyApi)
    expect(await screen.findByText('No completed sales yet.')).toBeTruthy()
    unmount()

    const errorApi: SalesHistoryApi = {
      list: vi.fn().mockRejectedValue(new SalesHistoryApiError('request', 'History is unavailable.')),
      getById: vi.fn(),
    }
    renderSales('/sales/history', errorApi)
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'History is unavailable.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading history' }))
    await waitFor(() => expect(errorApi.list).toHaveBeenCalledTimes(2))
  })

  it('shows a missing-sale state and redirects expired API sessions to login', async () => {
    const missingApi: SalesHistoryApi = {
      list: vi.fn(),
      getById: vi.fn().mockRejectedValue(new SalesHistoryApiError('not_found', 'This sale could not be found.')),
    }
    const { unmount } = renderSales('/sales/404', missingApi)
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'This sale could not be found.')
    unmount()

    const expiredApi: SalesHistoryApi = {
      list: vi.fn().mockRejectedValue(new SalesHistoryApiError('unauthenticated', 'You are not signed in.')),
      getById: vi.fn(),
    }
    renderSales('/sales/history', expiredApi)
    expect(await screen.findByText('Sign in to your account')).toBeTruthy()
    expect(outletContext.expire).toHaveBeenCalled()
  })

  it('protects a refreshed history URL from guests', async () => {
    window.history.replaceState({}, '', '/sales/history')
    const originalAdapter = api.defaults.adapter
    api.defaults.adapter = async (config) => {
      const response: AxiosResponse = {
        data: { message: 'Unauthenticated.' }, status: 401, statusText: 'Unauthorized', headers: {}, config,
      }
      throw new AxiosError('Unauthenticated', 'ERR_BAD_REQUEST', config, null, response)
    }
    try {
      render(<App />)
      expect(await screen.findByRole('heading', { name: 'Sign in to your account' })).toBeTruthy()
    } finally {
      api.defaults.adapter = originalAdapter
    }
  })
})

describe('sales history HTTP adapter', () => {
  const originalAdapter = api.defaults.adapter

  beforeEach(() => { api.defaults.adapter = originalAdapter })
  afterEach(() => { api.defaults.adapter = originalAdapter })

  it('requests the selected history page and a sale detail with the shared API client', async () => {
    const requests: Array<{ url?: string; method?: string; params?: unknown; withCredentials?: boolean }> = []
    api.defaults.adapter = async (config) => {
      requests.push(config)
      const data = config.url === '/api/sales'
        ? { message: 'Sales retrieved successfully.', ...oneSalePage }
        : { message: 'Sale retrieved.', data: sale }
      return { data, status: 200, statusText: 'OK', headers: {}, config }
    }

    const controller = new AbortController()
    expect(await httpSalesHistoryApi.list(3, controller.signal)).toEqual(oneSalePage)
    expect(await httpSalesHistoryApi.getById(91, controller.signal)).toEqual(sale)
    expect(requests.map(({ url, method }) => [url, method])).toEqual([
      ['/api/sales', 'get'], ['/api/sales/91', 'get'],
    ])
    expect(requests[0].params).toEqual({ page: 3 })
    expect(requests.every((request) => request.withCredentials)).toBe(true)
  })

  it('maps a missing detail response to the missing-sale error state', async () => {
    api.defaults.adapter = async (config) => {
      const response: AxiosResponse = {
        data: { message: 'Not found.' }, status: 404, statusText: 'Not Found', headers: {}, config,
      }
      throw new AxiosError('Not found', 'ERR_BAD_REQUEST', config, null, response)
    }
    await expect(httpSalesHistoryApi.getById(404)).rejects.toMatchObject({ kind: 'not_found' })
  })
})
