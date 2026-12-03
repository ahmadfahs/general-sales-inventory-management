import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  // Icon shown next to the label (see the design).
  icon: LucideIcon
  // Error text shown under the input. When set, the input turns red.
  error?: string
  // Optional element inside the input on the right (used for the show/hide button).
  trailing?: ReactNode
}

export default function TextField({
  label,
  icon: Icon,
  error,
  trailing,
  required,
  ...inputProps
}: TextFieldProps) {
  // A unique id links the label to the input, so clicking the label focuses the input.
  const id = useId()
  const errorId = `${id}-error`

  return (
    <div>
      <label htmlFor={id} className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
        <Icon aria-hidden="true" className="h-5 w-5 text-primary" />
        <span>{label}</span>
        {/* The red required star. Hidden from screen readers because the input has "required". */}
        {required && (
          <span aria-hidden="true" className="text-danger">
            *
          </span>
        )}
      </label>

      <div className="relative">
        <input
          {...inputProps}
          id={id}
          required={required}
          // Tells screen readers the value is wrong and where the message is.
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={[
            'h-12 w-full rounded-xl border bg-white pl-4 text-base text-ink',
            'placeholder:text-muted/70 focus:outline-none focus:ring-2',
            // Extra space on the right so text does not run under the trailing button.
            trailing ? 'pr-12' : 'pr-4',
            error
              ? 'border-danger focus:ring-danger/30'
              : 'border-line focus:border-primary focus:ring-primary/30',
            'disabled:cursor-not-allowed disabled:bg-page',
          ].join(' ')}
        />
        {trailing && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-3">{trailing}</div>
        )}
      </div>

      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}