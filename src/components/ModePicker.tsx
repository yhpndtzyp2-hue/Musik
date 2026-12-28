import type { MusicMode } from '../game/types'

const modes: { value: MusicMode; title: string; text: string }[] = [
  { value: 'wechsel', title: 'DJ wechselt', text: 'Jede Runde legt jemand anderes auf. Die Musik kommt aus dem Handy des DJs.' },
  { value: 'fest', title: 'Festes Musik-Handy', text: 'Ein Handy bleibt an der Box. Wer es bedient, rät nicht mit.' },
]

interface Props {
  value: MusicMode
  onChange: (mode: MusicMode) => void
  disabled?: boolean
}

export function ModePicker({ value, onChange, disabled = false }: Props) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 text-lg font-bold">Wer legt auf?</legend>
      <div className="space-y-2.5">
        {modes.map((mode) => (
          <label
            key={mode.value}
            className="flex cursor-pointer items-start gap-3.5 rounded-knopf bg-kiste-dunkel p-4 has-checked:bg-white has-checked:text-kiste-dunkel has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-white"
          >
            <input
              type="radio"
              name="musik-modus"
              value={mode.value}
              checked={value === mode.value}
              onChange={() => onChange(mode.value)}
              className="mt-0.5 size-6 flex-none appearance-none rounded-full border-3 border-current outline-none checked:border-[7px]"
            />
            <span>
              <span className="block text-lg leading-7 font-extrabold">{mode.title}</span>
              <span className="block leading-6">{mode.text}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
