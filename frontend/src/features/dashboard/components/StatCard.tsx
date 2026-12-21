
import type { LucideIcon } from 'lucide-react'
import { ArrowUpRight } from 'lucide-react'

interface StatCardProps {
  title: string
  value: string
  description: string
  icon: LucideIcon
  iconColor: string
  iconBackground: string
}

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  iconColor,
  iconBackground,
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <h3 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </h3>
        </div>

        <div className={`rounded-xl p-3 ${iconBackground} ${iconColor}`}>
          <Icon size={23} strokeWidth={2} />
        </div>
      </div>

      <div className="mt-4 flex items-center gap-1 border-t border-slate-100 pt-3">
        <ArrowUpRight size={14} className="text-slate-400" />
        <p className="text-xs text-slate-500">{description}</p>
      </div>
    </div>
  )
}

export default StatCard
