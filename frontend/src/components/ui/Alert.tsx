import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck } from 'lucide-react'

interface AlertProps {
  // success = green message, error = red message.
  variant: 'success' | 'error'
  children: ReactNode
}

// A small message box for form results.
export default function Alert({ variant, children }: AlertProps) {
  const isError = variant === 'error'
  const Icon = isError ? CircleAlert : CircleCheck

  return (
    <div
      // "alert" is read out immediately by screen readers; "status" is a polite announcement.
      role={isError ? 'alert' : 'status'}
      className={[
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
        isError
          ? 'border-danger/30 bg-red-50 text-danger'
          : 'border-success/30 bg-green-50 text-green-800',
      ].join(' ')}
    >
      <Icon
        aria-hidden="true"
        className={['mt-0.5 h-5 w-5 shrink-0', isError ? '' : 'text-success'].join(' ')}
      />
      <div>{children}</div>
    </div>
  )
}