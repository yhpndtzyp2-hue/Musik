import { ChoiceCard } from './ChoiceCard'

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
          <ChoiceCard key={option.value} type="radio" name={name} {...option} compact={compact} checked={value === option.value} onChange={() => onChange(option.value)} />
        ))}
      </div>
    </fieldset>
  )
}
