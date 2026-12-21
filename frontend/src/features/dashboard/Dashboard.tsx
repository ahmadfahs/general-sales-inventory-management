
import { useEffect, useState } from 'react'

import SalesChart from './components/SalesChart'
import PaymentMethods from './components/PaymentMethods'
import RecentSales from './components/RecentSales'
import TopSellingProducts from './components/TopSellingProducts'
import StatCard from './components/StatCard'
import LowStockProducts from './components/LowStockProducts'
import DetailViews from './components/DetailViews'

import {
  DollarSign,
  ShoppingBag,
  Package,
  AlertTriangle,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'

import {
  getDashboardSummary,
  getRecentSales,
  getBestSellingProducts,
  getLowStockProducts,
  type DashboardSummary,
  type RecentSale,
  type BestSellingProduct,
  type LowStockProduct,
} from './services/dashboard'

type DateRange = 'today' | 'week' | 'month' | 'custom'

function formatDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function getDateRange(range: Exclude<DateRange, 'custom'>) {
  const today = new Date()
  const end = new Date(today)
  const start = new Date(today)

  if (range === 'week') {
    const day = today.getDay()
    const difference = day === 0 ? 6 : day - 1
    start.setDate(today.getDate() - difference)
  }

  if (range === 'month') {
    start.setDate(1)
  }

  return {
    startDate: formatDate(start),
    endDate: formatDate(end),
  }
}

function isValidDate(value: string): boolean {
  if (!value) return false

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  )
}

function Dashboard() {
  const [dateRange, setDateRange] = useState<DateRange>('month')

  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const [initialDates] = useState(() => getDateRange('month'))

  const [appliedStartDate, setAppliedStartDate] = useState(
    initialDates.startDate
  )
  const [appliedEndDate, setAppliedEndDate] = useState(
    initialDates.endDate
  )

  const [dateError, setDateError] = useState('')

  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [summaryError, setSummaryError] = useState('')
  const [summaryLoading, setSummaryLoading] = useState(true)

  const [recentSales, setRecentSales] = useState<RecentSale[]>([])
  const [recentSalesLoading, setRecentSalesLoading] = useState(true)
  const [recentSalesError, setRecentSalesError] = useState('')
  const [recentSalesRetry, setRecentSalesRetry] = useState(0)

  const [bestSellingProducts, setBestSellingProducts] =
    useState<BestSellingProduct[]>([])
  const [bestSellingLoading, setBestSellingLoading] = useState(true)
  const [bestSellingError, setBestSellingError] = useState('')
  const [bestSellingRetry, setBestSellingRetry] = useState(0)

  const [lowStockProducts, setLowStockProducts] =
    useState<LowStockProduct[]>([])
  const [lowStockLoading, setLowStockLoading] = useState(true)
  const [lowStockError, setLowStockError] = useState('')
  const [lowStockRetry, setLowStockRetry] = useState(0)

  const [refreshKey, setRefreshKey] = useState(0)

  // Dashboard summary
  useEffect(() => {
    let cancelled = false

    setSummaryLoading(true)
    setSummaryError('')

    getDashboardSummary(appliedStartDate, appliedEndDate)
      .then((data) => {
        if (!cancelled) setSummary(data)
      })
      .catch((error) => {
        console.error('Dashboard summary error:', error)

        if (!cancelled) {
          setSummaryError('Unable to load dashboard summary.')
          setSummary(null)
        }
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [appliedStartDate, appliedEndDate, refreshKey])

  // Recent sales
  useEffect(() => {
    let cancelled = false

    setRecentSalesLoading(true)
    setRecentSalesError('')

    getRecentSales()
      .then((data) => {
        if (!cancelled) setRecentSales(data)
      })
      .catch((error) => {
        console.error('Recent sales error:', error)

        if (!cancelled) {
          setRecentSalesError('Unable to load recent sales.')
          setRecentSales([])
        }
      })
      .finally(() => {
        if (!cancelled) setRecentSalesLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [recentSalesRetry, refreshKey])

  // Top-selling products
  useEffect(() => {
    let cancelled = false

    setBestSellingLoading(true)
    setBestSellingError('')

    getBestSellingProducts()
      .then((data) => {
        if (!cancelled) setBestSellingProducts(data)
      })
      .catch((error) => {
        console.error('Best-selling products error:', error)

        if (!cancelled) {
          setBestSellingError('Unable to load top-selling products.')
          setBestSellingProducts([])
        }
      })
      .finally(() => {
        if (!cancelled) setBestSellingLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [bestSellingRetry, refreshKey])

  // Low-stock products
  useEffect(() => {
    let cancelled = false

    setLowStockLoading(true)
    setLowStockError('')

    getLowStockProducts()
      .then((data) => {
        if (!cancelled) setLowStockProducts(data)
      })
      .catch((error) => {
        console.error('Low-stock products error:', error)

        if (!cancelled) {
          setLowStockError('Unable to load low-stock products.')
          setLowStockProducts([])
        }
      })
      .finally(() => {
        if (!cancelled) setLowStockLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [lowStockRetry, refreshKey])

  function handlePresetChange(range: Exclude<DateRange, 'custom'>) {
    const dates = getDateRange(range)

    setDateRange(range)
    setDateError('')
    setAppliedStartDate(dates.startDate)
    setAppliedEndDate(dates.endDate)
  }

  function handleApplyDates() {
    if (!startDate || !endDate) {
      setDateError('Please select both start and end dates.')
      return
    }

    if (!isValidDate(startDate) || !isValidDate(endDate)) {
      setDateError('Please select valid dates.')
      return
    }

    if (startDate > endDate) {
      setDateError('Start date cannot be after end date.')
      return
    }

    setDateError('')
    setAppliedStartDate(startDate)
    setAppliedEndDate(endDate)
  }

  function handleRefresh() {
    setRefreshKey((previous) => previous + 1)
  }

  const money = (amount: number) =>
    `$${Number(amount).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`

  return (
    <div className="min-h-full space-y-5 bg-[#f7f9fc] p-1">

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard & Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Your store performance at a glance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([
            { label: 'Today', value: 'today' },
            { label: 'This Week', value: 'week' },
            { label: 'This Month', value: 'month' },
            { label: 'Custom', value: 'custom' },
          ] as const).map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => {
                if (item.value === 'custom') {
                  setDateRange('custom')
                  setDateError('')
                } else {
                  handlePresetChange(item.value)
                }
              }}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                dateRange === item.value
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={handleRefresh}
            title="Refresh dashboard"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* Custom Date Selection */}
      {dateRange === 'custom' && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end">
          <div className="flex flex-col gap-1">
            <label htmlFor="start-date" className="text-xs font-semibold text-slate-600">
              Start Date
            </label>
            <input
              id="start-date"
              type="date"
              value={startDate}
              onChange={(event) => {
                setStartDate(event.target.value)
                setDateError('')
              }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="end-date" className="text-xs font-semibold text-slate-600">
              End Date
            </label>
            <input
              id="end-date"
              type="date"
              value={endDate}
              onChange={(event) => {
                setEndDate(event.target.value)
                setDateError('')
              }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="button"
            onClick={handleApplyDates}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Apply
          </button>

          {dateError && (
            <p className="text-sm text-red-600">{dateError}</p>
          )}
        </div>
      )}

      {summaryError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {summaryError}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Sales"
          value={
            summaryLoading
              ? 'Loading...'
              : summary
                ? money(summary.gross_sales)
                : '$0.00'
          }
          description="Gross sales for selected period"
          icon={DollarSign}
          iconColor="text-blue-600"
          iconBackground="bg-blue-100"
        />

        <StatCard
          title="Number of Sales"
          value={
            summaryLoading
              ? 'Loading...'
              : String(summary?.completed_sales_count ?? 0)
          }
          description="Completed transactions"
          icon={ShoppingBag}
          iconColor="text-green-600"
          iconBackground="bg-green-100"
        />

        <StatCard
          title="Total Products"
          value={
            summaryLoading
              ? 'Loading...'
              : String(summary?.active_product_count ?? 0)
          }
          description="Active products"
          icon={Package}
          iconColor="text-purple-600"
          iconBackground="bg-purple-100"
        />

        <StatCard
          title="Low Stock"
          value={
            summaryLoading
              ? 'Loading...'
              : String(summary?.low_stock_count ?? 0)
          }
          description="Products at or below minimum stock"
          icon={AlertTriangle}
          iconColor="text-orange-600"
          iconBackground="bg-orange-100"
        />
      </div>

      {/* Charts */}
      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-3">
          <h2 className="mb-3 text-base font-bold text-slate-800">
            Sales Overview
          </h2>
          <SalesChart data={summary?.sales_trend ?? []} />
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-2">
          <h2 className="mb-3 text-base font-bold text-slate-800">
            Sales by Payment Method
          </h2>
          <PaymentMethods
            data={
              summary?.payment_methods ?? {
                cash: 0,
                card: 0,
                other: 0,
              }
            }
          />
        </div>
      </div>

      {/* Bottom Dashboard Sections */}
      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-slate-800">
            Top Selling Products
          </h2>
          <TopSellingProducts
            data={bestSellingProducts}
            loading={bestSellingLoading}
            error={bestSellingError}
            onRetry={() => setBestSellingRetry((previous) => previous + 1)}
          />
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-slate-800">
            Low Stock Products
          </h2>
          <LowStockProducts
            data={lowStockProducts}
            loading={lowStockLoading}
            error={lowStockError}
            onRetry={() => setLowStockRetry((previous) => previous + 1)}
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-800">
            Returns Summary
          </h2>

          <div className="flex min-h-40 flex-col items-center justify-center text-center">
            <div className="mb-3 rounded-full bg-blue-50 p-4 text-blue-600">
              <RotateCcw size={28} />
            </div>
            <p className="text-sm font-semibold text-slate-700">
              Returns data unavailable
            </p>
            <p className="mt-1 text-xs text-slate-500">
              This section will display return count and refund amount when the Returns API is ready.
            </p>
          </div>
        </div>
      </div>

      {/* Recent Sales */}
      <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-base font-bold text-slate-800">
          Recent Sales
        </h2>
        <RecentSales
          data={recentSales}
          loading={recentSalesLoading}
          error={recentSalesError}
          onRetry={() => setRecentSalesRetry((previous) => previous + 1)}
        />
      </div>

      {/* Sales and Inventory Details */}
      <div className="min-w-0">
        <DetailViews
          startDate={appliedStartDate}
          endDate={appliedEndDate}
        />
      </div>
    </div>
  )
}

export default Dashboard
