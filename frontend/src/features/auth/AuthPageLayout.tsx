import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Store } from 'lucide-react'

interface AuthPageLayoutProps {
  children: ReactNode
  description: string
  icon: LucideIcon
  title: string
  wide?: boolean
}

export default function AuthPageLayout({
  children,
  description,
  icon: PageIcon,
  title,
  wide = false,
}: AuthPageLayoutProps) {
  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-linear-to-b from-blue-50 via-white to-blue-50 px-4 py-10 sm:py-14">
      <svg
        viewBox="0 0 1600 360"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 w-full rotate-180 sm:h-52"
      >
        <path d="M0 145 C250 20 420 290 720 150 S1200 55 1600 160 V360 H0Z" fill="#DBEAFE" opacity="0.52" />
        <path d="M0 215 C260 100 480 340 810 210 S1270 100 1600 225 V360 H0Z" fill="#BFDBFE" opacity="0.34" />
        <path d="M0 280 C300 185 540 360 900 270 S1310 185 1600 285 V360 H0Z" fill="#93C5FD" opacity="0.2" />
      </svg>
      <svg
        viewBox="0 0 1600 360"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-48 w-full sm:h-64"
      >
        <path d="M0 145 C250 20 420 290 720 150 S1200 55 1600 160 V360 H0Z" fill="#DBEAFE" opacity="0.72" />
        <path d="M0 215 C260 100 480 340 810 210 S1270 100 1600 225 V360 H0Z" fill="#BFDBFE" opacity="0.55" />
        <path d="M0 280 C300 185 540 360 900 270 S1310 185 1600 285 V360 H0Z" fill="#93C5FD" opacity="0.3" />
      </svg>

      <div className={`relative z-10 w-full ${wide ? 'max-w-xl' : 'max-w-md'}`}>
        <header className="mb-7 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-blue-600/20">
            <Store aria-hidden="true" className="h-7 w-7" strokeWidth={2.5} />
          </div>
          <p className="mt-3 text-lg font-bold leading-tight text-ink">Store Management</p>
          <p className="mt-1 text-sm text-muted">Sales &amp; Inventory Management System</p>
        </header>

        <section className="rounded-3xl border border-white/80 bg-white/95 p-6 shadow-2xl shadow-blue-900/10 backdrop-blur sm:p-9">
          <div className="mb-6 flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-primary">
              <PageIcon aria-hidden="true" className="h-6 w-6" />
            </div>
            <div className="min-w-0 pt-0.5">
              <h1 className="text-xl font-bold leading-tight text-ink sm:text-2xl">{title}</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{description}</p>
            </div>
          </div>
          {children}
        </section>
        <p className="mt-6 text-center text-xs font-medium tracking-wide text-slate-600">Manage · Track · Grow</p>
      </div>
    </main>
  )
}
