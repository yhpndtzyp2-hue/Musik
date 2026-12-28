import { useState, type ComponentProps } from 'react'
import { Field } from './Field'

/** Passwortfeld, das man zum Nachsehen aufdecken kann. */
export function PasswordField(props: Omit<ComponentProps<typeof Field>, 'type'>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Field {...props} type={visible ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button
        type="button"
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
        className="absolute -top-2 right-0 h-11 pl-3 font-semibold text-kiste-hell underline underline-offset-4"
      >
        {visible ? 'Verbergen' : 'Anzeigen'}
      </button>
    </div>
  )
}
