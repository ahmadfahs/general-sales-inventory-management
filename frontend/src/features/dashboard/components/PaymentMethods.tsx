
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts'

interface PaymentMethodsProps {
  data: {
    cash: number
    card: number
    other: number
  }
}

function PaymentMethods({ data }: PaymentMethodsProps) {
  const items = [
    { name: 'Cash', value: Number(data.cash), color: '#2563eb' },
    { name: 'Card', value: Number(data.card), color: '#16a34a' },
    { name: 'Other', value: Number(data.other), color: '#f59e0b' },
  ]

  const total = items.reduce((sum, item) => sum + item.value, 0)

  return (
    <div className="flex h-full flex-col">
      <div className="relative h-56 w-full">
        {total > 0 ? (
          <>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={items.filter((item) => item.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={90}
                  paddingAngle={4}
                  stroke="none"
                >
                  {items.filter((item) => item.value > 0).map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Pie>

                <Tooltip
                  formatter={(value) => `$${Number(value).toLocaleString()}`}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs text-slate-400">Total Sales</span>
              <span className="mt-1 text-xl font-bold text-slate-900">
                ${total.toLocaleString('en-US')}
              </span>
            </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            No payment data available.
          </div>
        )}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        {items.map((item) => (
          <div key={item.name} className="rounded-lg bg-slate-50 p-2 text-center">
            <div className="mx-auto mb-2 h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
            <p className="text-xs text-slate-500">{item.name}</p>
            <p className="mt-1 text-xs font-bold text-slate-800">
              ${item.value.toLocaleString('en-US')}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

export default PaymentMethods
