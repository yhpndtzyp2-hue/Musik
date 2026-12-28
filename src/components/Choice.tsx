interface Props<T extends string> {
  legend: string
  /** Eindeutig je Auswahl, sonst schalten sich zwei Gruppen gegenseitig um. */
  name: string
  options: { value: T; title: string; text?: string }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  /** Nebeneinander statt untereinander, für kurze Texte. */
  compact?: boolean
}

export function Choice<T extends string>({ legend, name, options, value, onChange, disabled = false, compact = false }: Props<T>) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="mb-2 text-lg font-bold">{legend}</legend>
      <div className={compact ? 'grid grid-cols-2 gap-2.5' : 'space-y-2.5'}>
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer rounded-knopf bg-kiste-dunkel has-checked:bg-white has-checked:text-kiste-dunkel has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-white ${compact ? 'min-h-14 items-center gap-2.5 px-3 py-2' : 'items-start gap-3.5 p-4'}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="mt-0.5 size-6 flex-none appearance-none rounded-full border-3 border-current outline-none checked:border-[7px]"
            />
            <span>
              <span className={`block font-extrabold ${compact ? 'leading-5' : 'text-lg leading-7'}`}>{option.title}</span>
              {option.text && <span className="block leading-6">{option.text}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
