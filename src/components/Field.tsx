import { useId, type InputHTMLAttributes } from 'react'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | undefined }

export function Field({ label, error, className = '', ...rest }: Props) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-lg font-bold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-fehler` : undefined}
        className={`h-16 w-full rounded-knopf bg-white px-4 text-xl font-bold text-kiste-dunkel ${className}`}
        {...rest}
      />
      {error && (
        <p id={`${id}-fehler`} className="mt-2 font-semibold text-fehler">
          {error}
        </p>
      )}
    </div>
  )
}
