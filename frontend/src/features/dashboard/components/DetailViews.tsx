
import { useEffect, useState } from 'react'
import {
  getSalesDetails,
  getInventoryMovements,
  type SaleDetail,
  type InventoryMovement,
} from '../services/dashboard'

interface DetailViewsProps {
  startDate?: string
  endDate?: string
}

function DetailViews({ startDate, endDate }: DetailViewsProps) {
  const [activeTab, setActiveTab] = useState<'sales' | 'inventory'>('sales')

  const [sales, setSales] = useState<SaleDetail[]>([])
  const [movements, setMovements] = useState<InventoryMovement[]>([])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadDetails() {
      setLoading(true)
      setError('')

      try {
        const [salesData, movementsData] = await Promise.all([
          getSalesDetails(startDate, endDate),
          getInventoryMovements(startDate, endDate),
        ])

        if (!cancelled) {
          setSales(salesData)
          setMovements(movementsData)
        }
      } catch {
        if (!cancelled) {
          setError('Unable to load detailed records. Please try again.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadDetails()

    return () => {
      cancelled = true
    }
  }, [startDate, endDate])

  return (
    <div className="rounded-xl border border-line bg-white p-5">
      <div className="mb-5">
        <h2 className="text-lg font-bold text-ink">
          Detailed Records
        </h2>
        <p className="mt-1 text-sm text-muted">
          Sales and inventory activity
        </p>
      </div>

      <div className="mb-5 flex gap-3 border-b border-line">
        <button
          onClick={() => setActiveTab('sales')}
          className={`border-b-2 px-3 py-2 text-sm font-medium ${
            activeTab === 'sales'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-muted'
          }`}
        >
          Sales Details
        </button>

        <button
          onClick={() => setActiveTab('inventory')}
          className={`border-b-2 px-3 py-2 text-sm font-medium ${
            activeTab === 'inventory'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-muted'
          }`}
        >
          Inventory Details
        </button>
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-muted">
          Loading records...
        </p>
      ) : error ? (
        <p className="py-6 text-center text-sm text-red-600">
          {error}
        </p>
      ) : (
        <div className="overflow-x-auto">
          {activeTab === 'sales' ? (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="px-3 py-3">Sale Reference</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Payment</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                </tr>
              </thead>

              <tbody>
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-muted">
                      No sales found.
                    </td>
                  </tr>
                ) : sales.map((sale) => (
                  <tr key={sale.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-4 font-medium text-ink">
                      {sale.sale_number}
                    </td>
                    <td className="px-3 py-4 text-muted">
                      {new Date(sale.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-4 text-ink">
                      {sale.payment_method}
                    </td>
                    <td className="px-3 py-4 text-right font-semibold text-ink">
                      ${Number(sale.total_amount).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">Movement</th>
                  <th className="px-3 py-3">Quantity</th>
                  <th className="px-3 py-3">Date</th>
                </tr>
              </thead>

              <tbody>
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-muted">
                      No inventory movements found.
                    </td>
                  </tr>
                ) : movements.map((movement) => (
                  <tr key={movement.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-4 font-medium text-ink">
                      {movement.product_name}
                    </td>
                    <td className="px-3 py-4 text-ink">
                      {movement.type}
                    </td>
                    <td className="px-3 py-4 text-ink">
                      {movement.quantity}
                    </td>
                    <td className="px-3 py-4 text-muted">
                      {new Date(movement.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}

export default DetailViews
