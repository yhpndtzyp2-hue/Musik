import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { NoRoomsYet } from '../components/NoRoomsYet'
import { Screen } from '../components/Screen'
import { cleanName, NAME_MAX } from '../game/entry'
import { loadName, saveName } from '../lib/savedName'

type MusicMode = 'wechsel' | 'fest'

const modes: { value: MusicMode; title: string; text: string }[] = [
  { value: 'wechsel', title: 'DJ wechselt', text: 'Jede Runde legt jemand anderes auf. Die Musik kommt aus dem Handy des DJs.' },
  { value: 'fest', title: 'Festes Musik-Handy', text: 'Ein Handy bleibt an der Box. Wer es bedient, rät nicht mit.' },
]

export function CreateGame() {
  const [name, setName] = useState(loadName)
  const [mode, setMode] = useState<MusicMode>('wechsel')
  const [error, setError] = useState<string>()
  const [done, setDone] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const cleaned = cleanName(name)
    if (!cleaned) {
      setError('Gib zuerst deinen Namen ein.')
      return
    }
    setName(cleaned)
    saveName(cleaned)
    setDone(true)
  }

  return (
    <Screen
      title="Spiel erstellen"
      actions={
        <Button type="submit" form="erstellen">
          Raum öffnen
        </Button>
      }
    >
      <form id="erstellen" noValidate onSubmit={submit} className="space-y-7">
        <Field
          label="Dein Name"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="nickname"
          enterKeyHint="done"
          error={error}
          onChange={(event) => {
            setName(event.target.value)
            setError(undefined)
            setDone(false)
          }}
        />

        <fieldset>
          <legend className="mb-2 text-lg font-bold">Wer legt auf?</legend>
          <div className="space-y-2.5">
            {modes.map(({ value, title, text }) => (
              <label
                key={value}
                className="flex cursor-pointer items-start gap-3.5 rounded-knopf bg-kiste-dunkel p-4 has-checked:bg-white has-checked:text-kiste-dunkel has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-white"
              >
                <input
                  type="radio"
                  name="musik-modus"
                  value={value}
                  checked={mode === value}
                  onChange={() => {
                    setMode(value)
                    setDone(false)
                  }}
                  className="mt-0.5 size-6 flex-none appearance-none rounded-full border-3 border-current outline-none checked:border-[7px]"
                />
                <span>
                  <span className="block text-lg leading-7 font-extrabold">{title}</span>
                  <span className="block leading-6">{text}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {done && <NoRoomsYet />}
      </form>
    </Screen>
  )
}
