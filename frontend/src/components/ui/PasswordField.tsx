import { useState } from 'react'
import type { ComponentProps } from 'react'
import { Eye, EyeOff, Lock } from 'lucide-react'
import TextField from './TextField'

// Same props as TextField, except the ones this component decides itself.
type PasswordFieldProps = Omit<ComponentProps<typeof TextField>, 'icon' | 'type' | 'trailing'>

export default function PasswordField(props: PasswordFieldProps) {
  // Whether the password is currently shown as plain text.
  const [visible, setVisible] = useState(false)

  return (
    <TextField
      {...props}
      icon={Lock}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          // type="button" so clicking the eye never submits the form.
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="rounded-md p-1 text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="h-5 w-5" />
          ) : (
            <Eye aria-hidden="true" className="h-5 w-5" />
          )}
        </button>
      }
    />
  )
}