import { limits, type Ending } from '../game/types'
import { Choice } from './Choice'
import { Stepper } from './Stepper'

const DEFAULT_TARGET = 10

interface Props {
  value: Ending
  /** Kleine Zeile unter der Rundenzahl. */
  hint?: string
  disabled?: boolean
  onChange: (part: Partial<Ending>) => void
}

/** Wann ist Schluss: nach einer festen Rundenzahl oder sobald jemand genug Karten hat. */
export function EndingPicker({ value: { rounds, target }, hint, disabled = false, onChange }: Props) {
  return (
    <div className="space-y-4">
      <Choice
        compact
        legend="Wann ist Schluss?"
        name="spielende"
        disabled={disabled}
        value={target === null ? 'runden' : 'karten'}
        options={[
          { value: 'runden', title: 'Nach festen Runden' },
          { value: 'karten', title: `Wer zuerst ${target ?? DEFAULT_TARGET} Karten hat` },
        ]}
        onChange={(kind) => onChange({ target: kind === 'karten' ? DEFAULT_TARGET : null })}
      />
      {target === null ? (
        <Stepper label="Runden" {...(hint && { hint })} value={rounds} {...limits.rounds} disabled={disabled} onChange={(next) => onChange({ rounds: next })} />
      ) : (
        <Stepper label="Karten zum Sieg" hint="Die Startkarte zählt mit" value={target} {...limits.target} disabled={disabled} onChange={(next) => onChange({ target: next })} />
      )}
    </div>
  )
}
