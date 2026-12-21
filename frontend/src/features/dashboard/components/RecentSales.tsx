
interface RecentSale {
  id: number
  sale_number: string
  total_amount: number
  payment_method: 'cash' | 'card' | 'other'
  created_at: string
}

interface RecentSalesProps {
  data: RecentSale[]
  loading?: boolean
  error?: string
  onRetry?: () => void
}

function RecentSales({
  data,
  loading = false,
  error = '',
  onRetry,
}: RecentSalesProps) {
  return (
    <div className="w-full overflow-x-auto">
      {loading ? (
        <p className="py-8 text-center text-sm text-slate-400">Loading recent sales...</p>
      ) : error ? (
        <div className="py-8 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={onRetry} className="mt-2 text-xs font-semibold text-blue-600">
            Try Again
          </button>
        </div>
      ) : data.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">No recent sales found.</p>
      ) : (
        <table className="w-full min-w-[550px] text-left">
          <thead>
            <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
              <th className="px-3 py-3 font-semibold">Sale Number</th>
              <th className="px-3 py-3 font-semibold">Date</th>
              <th className="px-3 py-3 font-semibold">Payment</th>
              <th className="px-3 py-3 text-right font-semibold">Amount</th>
            </tr>
          </thead>

          <tbody>
            {data.map((sale) => (
              <tr key={sale.id} className="border-b border-slate-50 text-sm last:border-0 hover:bg-slate-50">
                <td className="px-3 py-3 font-semibold text-slate-700">
                  {sale.sale_number}
                </td>
                <td className="px-3 py-3 text-slate-500">
                  {new Date(sale.created_at).toLocaleDateString()}
                </td>
                <td className="px-3 py-3">
                  <span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold capitalize text-blue-700">
                    {sale.payment_method}
                  </span>
                </td>
                <td className="px-3 py-3 text-right font-bold text-slate-800">
                  ${Number(sale.total_amount).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

export default RecentSales
