import { api } from "../../../api/client"

export interface DashboardSummary {
  gross_sales: number
  completed_sales_count: number
  active_product_count: number
  low_stock_count: number

  payment_methods: {
    cash: number
    card: number
    other: number
  }

  comparison: null | {
    [key: string]: unknown
  }

  sales_trend: {
    date: string
    gross_sales: number
  }[]
}

export interface RecentSale {
  id: number
  sale_number: string
  total_amount: number
  payment_method: 'cash' | 'card' | 'other'
  created_at: string
}

export interface LowStockProduct {
  id: number
  name: string
  sku: string
  quantity: number
  minimum_stock_level: number
}

export interface BestSellingProduct {
  id: number
  name: string
  sku: string
  quantity_sold: number
}

export async function getDashboardSummary(
  startDate?: string,
  endDate?: string,
): Promise<DashboardSummary> {
  const response = await api.get('/api/dashboard/summary', {
    params: {
      start_date: startDate,
      end_date: endDate,
    },
  })

  return response.data.data ?? response.data
}

export async function getRecentSales(): Promise<RecentSale[]> {
  const response = await api.get('/api/dashboard/recent-sales')

  const data = response.data.data ?? response.data

  return Array.isArray(data) ? data : data.data ?? []
}

export async function getLowStockProducts(): Promise<LowStockProduct[]> {
  const response = await api.get('/api/dashboard/low-stock')

  const data = response.data.data ?? response.data

  return Array.isArray(data) ? data : data.data ?? []
}

export async function getBestSellingProducts(): Promise<BestSellingProduct[]> {
  const response = await api.get('/api/dashboard/best-selling-products')

  const data = response.data.data ?? response.data

  return Array.isArray(data) ? data : data.data ?? []
}

export interface SaleDetail {
  id: number
  sale_number: string
  total_amount: number
  payment_method: string
  created_at: string
}

export interface InventoryMovement {
  id: number
  product_name: string
  type: string
  quantity: number
  created_at: string
}

function extractRecords<T>(responseData: any): T[] {
  const data = responseData.data ?? responseData

  if (Array.isArray(data)) {
    return data
  }

  if (Array.isArray(data.data)) {
    return data.data
  }

  return []
}

export async function getSalesDetails(
  startDate?: string,
  endDate?: string,
): Promise<SaleDetail[]> {
  const response = await api.get('/api/sales', {
    params: {
      start_date: startDate,
      end_date: endDate,
    },
  })

  return extractRecords<SaleDetail>(response.data)
}

export async function getInventoryMovements(
  startDate?: string,
  endDate?: string,
): Promise<InventoryMovement[]> {
  const response = await api.get('/api/inventory/movements', {
    params: {
      start_date: startDate,
      end_date: endDate,
    },
  })

  return extractRecords<InventoryMovement>(response.data)
}
