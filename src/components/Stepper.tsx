interface Props {
  label: string
  value: number
  unit?: string
  hint?: string
  min: number
  max: number
  step?: number
  disabled?: boolean
  onChange: (value: number) => void
}

export function Stepper({ label, value, unit, hint, min, max, step = 1, disabled = false, onChange }: Props) {
  const button = 'flex size-14 flex-none items-center justify-center rounded-knopf bg-white text-kiste-dunkel active:translate-y-px disabled:opacity-50'
  return (
    <div role="group" aria-label={label} className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-lg leading-6 font-bold">{label}</p>
        {hint && <p className="text-[15px] leading-5 text-kiste-hell">{hint}</p>}
      </div>
      <button type="button" aria-label={`${label}: weniger`} disabled={disabled || value - step < min} onClick={() => onChange(value - step)} className={button}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" strokeWidth="4"><path d="M3 11h16" /></svg>
      </button>
      <output aria-live="polite" className="w-14 text-center">
        <span className="schrift-breit block text-[28px] leading-8 tabular-nums">{value}</span>
        {unit && <span className="block text-sm leading-4 text-kiste-hell">{unit}</span>}
      </output>
      <button type="button" aria-label={`${label}: mehr`} disabled={disabled || value + step > max} onClick={() => onChange(value + step)} className={button}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" strokeWidth="4"><path d="M3 11h16M11 3v16" /></svg>
      </button>
    </div>
  )
}
