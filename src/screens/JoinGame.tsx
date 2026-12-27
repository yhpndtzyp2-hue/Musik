import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { NoRoomsYet } from '../components/NoRoomsYet'
import { Screen } from '../components/Screen'
import { cleanName, CODE_LENGTH, isCompleteCode, NAME_MAX, normalizeCode } from '../game/entry'
import { loadName, saveName } from '../lib/savedName'

/** Ein QR-Code führt auf /beitreten?code=ABCD und füllt den Code schon aus. */
const codeFromLink = () => normalizeCode(new URLSearchParams(window.location.search).get('code') ?? '')

export function JoinGame() {
  const [code, setCode] = useState(codeFromLink)
  const [name, setName] = useState(loadName)
  const [errors, setErrors] = useState<{ code?: string; name?: string }>({})
  const [done, setDone] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const cleaned = cleanName(name)
    const next: typeof errors = {}
    if (!isCompleteCode(code)) next.code = `Der Code hat ${CODE_LENGTH} Buchstaben.`
    if (!cleaned) next.name = 'Gib deinen Namen ein.'
    setErrors(next)
    if (next.code || next.name) return
    setName(cleaned)
    saveName(cleaned)
    setDone(true)
  }

  return (
    <Screen
      title="Spiel beitreten"
      intro="Den Code siehst du auf dem Handy, das den Raum geöffnet hat."
      actions={
        <Button type="submit" form="beitreten">
          Beitreten
        </Button>
      }
    >
      <form id="beitreten" noValidate onSubmit={submit} className="space-y-7">
        <Field
          label="Code"
          value={code}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          error={errors.code}
          className="schrift-breit h-20! text-[40px]! tracking-[0.2em]"
          onChange={(event) => {
            setCode(normalizeCode(event.target.value))
            setErrors((old) => ({ ...old, code: undefined }))
            setDone(false)
          }}
        />
        <Field
          label="Dein Name"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="nickname"
          enterKeyHint="done"
          error={errors.name}
          onChange={(event) => {
            setName(event.target.value)
            setErrors((old) => ({ ...old, name: undefined }))
            setDone(false)
          }}
        />
        {done && <NoRoomsYet />}
      </form>
    </Screen>
  )
}
