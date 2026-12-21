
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

type ApiRecord = Record<string, unknown>

function isApiRecord(value: unknown): value is ApiRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function extractRecords<T>(responseData: unknown): T[] {
  if (Array.isArray(responseData)) {
    return responseData as T[]
  }

  if (!isApiRecord(responseData)) {
    return []
  }

  const data = responseData.data

  if (Array.isArray(data)) {
    return data as T[]
  }

  if (isApiRecord(data) && Array.isArray(data.data)) {
    return data.data as T[]
  }

  return []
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
  return extractRecords<RecentSale>(response.data)
}

export async function getLowStockProducts(): Promise<LowStockProduct[]> {
  const response = await api.get('/api/dashboard/low-stock')
  return extractRecords<LowStockProduct>(response.data)
}

export async function getBestSellingProducts(): Promise<BestSellingProduct[]> {
  const response = await api.get('/api/dashboard/best-selling-products')
  return extractRecords<BestSellingProduct>(response.data)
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
