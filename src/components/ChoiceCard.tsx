interface Props {
  /** „radio“: genau eine aus der Gruppe. „checkbox“: mehrere sind möglich. */
  type: 'radio' | 'checkbox'
  name: string
  value: string
  title: string
  text?: string | undefined
  checked: boolean
  compact?: boolean
  onChange: () => void
}

export function ChoiceCard({ type, name, value, title, text, checked, compact = false, onChange }: Props) {
  const input = { type, name, value, checked, onChange }
  return (
    <label
      className={`flex cursor-pointer rounded-knopf bg-kiste-dunkel has-checked:bg-white has-checked:text-kiste-dunkel has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-white ${compact ? 'min-h-14 items-center gap-2.5 px-3 py-2' : 'items-start gap-3.5 p-4'}`}
    >
      {type === 'radio' ? (
        <input {...input} className="mt-0.5 size-6 flex-none appearance-none rounded-full border-3 border-current outline-none checked:border-[7px]" />
      ) : (
        <span className="relative mt-0.5 size-6 flex-none">
          <input {...input} className="peer block size-6 appearance-none rounded-[5px] border-3 border-current outline-none checked:bg-current" />
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" className="pointer-events-none absolute inset-0 hidden peer-checked:block">
            <path d="m6 12.5 4.2 4.2L18 8" />
          </svg>
        </span>
      )}
      <span>
        <span className={`block font-extrabold ${compact ? 'leading-5' : 'text-lg leading-7'}`}>{title}</span>
        {text && <span className="block leading-6">{text}</span>}
      </span>
    </label>
  )
}
