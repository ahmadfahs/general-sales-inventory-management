
interface LowStockProduct {
  id: number
  name: string
  sku: string
  quantity: number
  minimum_stock_level: number
}

interface LowStockProductsProps {
  data: LowStockProduct[]
  loading?: boolean
  error?: string
  onRetry?: () => void
}

function LowStockProducts({
  data,
  loading = false,
  error = '',
  onRetry,
}: LowStockProductsProps) {
  return (
    <div className="space-y-3">
      {loading ? (
        <p className="py-8 text-center text-sm text-slate-400">Loading stock...</p>
      ) : error ? (
        <div className="py-8 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={onRetry} className="mt-2 text-xs font-semibold text-blue-600">
            Try Again
          </button>
        </div>
      ) : data.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">No low-stock products.</p>
      ) : (
        data.map((product) => {
          const critical = product.quantity === 0

          return (
            <div key={product.id} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {product.name}
                </p>
                <p className="text-xs text-slate-400">{product.sku}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Minimum: {product.minimum_stock_level}
                </p>
              </div>

              <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                critical
                  ? 'bg-red-50 text-red-600'
                  : 'bg-orange-50 text-orange-600'
              }`}>
                {product.quantity} left
              </span>
            </div>
          )
        })
      )}
    </div>
  )
}

export default LowStockProducts
