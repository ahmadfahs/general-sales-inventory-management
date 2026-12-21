
interface BestSellingProduct {
  id: number
  name: string
  sku: string
  quantity_sold: number
}

interface TopSellingProductsProps {
  data: BestSellingProduct[]
  loading?: boolean
  error?: string
  onRetry?: () => void
}

function TopSellingProducts({
  data,
  loading = false,
  error = '',
  onRetry,
}: TopSellingProductsProps) {
  return (
    <div className="space-y-3">
      {loading ? (
        <p className="py-8 text-center text-sm text-slate-400">Loading products...</p>
      ) : error ? (
        <div className="py-8 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={onRetry} className="mt-2 text-xs font-semibold text-blue-600">
            Try Again
          </button>
        </div>
      ) : data.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">No products available.</p>
      ) : (
        data.map((product, index) => (
          <div key={product.id} className="flex items-center gap-3 border-b border-slate-100 pb-3 last:border-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-sm font-bold text-blue-600">
              {index + 1}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-800">
                {product.name}
              </p>
              <p className="text-xs text-slate-400">{product.sku}</p>
            </div>

            <span className="whitespace-nowrap rounded-full bg-green-50 px-2 py-1 text-xs font-semibold text-green-700">
              {product.quantity_sold} sold
            </span>
          </div>
        ))
      )}
    </div>
  )
}

export default TopSellingProducts
