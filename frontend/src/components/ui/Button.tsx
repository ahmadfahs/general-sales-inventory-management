import type { ButtonHTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  // Optional icon on the left of the text.
  icon?: LucideIcon
  // While true: shows a spinner and blocks clicks (prevents double submits).
  loading?: boolean
  fullWidth?: boolean
}

export default function Button({
  icon: Icon,
  loading = false,
  fullWidth = false,
  // Default to "button" so a button never submits a form by accident.
  // Pass type="submit" when you want a submit button.
  type = 'button',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={[
        'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5',
        'text-base font-semibold text-white shadow-sm transition-colors hover:bg-blue-700',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        'disabled:cursor-not-allowed disabled:opacity-60',
        fullWidth ? 'w-full' : '',
      ].join(' ')}
    >
      {loading ? (
        <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
      ) : (
        Icon && <Icon aria-hidden="true" className="h-5 w-5" />
      )}
      {children}
    </button>
  )
}