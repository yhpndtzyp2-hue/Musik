import { useState, type FormEvent } from 'react'
import { navigate, roomPath } from '../app/router'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { ModePicker } from '../components/ModePicker'
import { Notice } from '../components/Notice'
import { Screen } from '../components/Screen'
import { api } from '../game/api'
import { cleanName, NAME_MAX } from '../game/entry'
import { toGameError } from '../game/errors'
import type { MusicMode } from '../game/types'
import { loadName, saveName } from '../lib/savedName'
import { saveRoom } from '../lib/savedRoom'

export function CreateGame() {
  const [name, setName] = useState(loadName)
  const [mode, setMode] = useState<MusicMode>('wechsel')
  const [nameError, setNameError] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const cleaned = cleanName(name)
    if (!cleaned) {
      setNameError('Gib zuerst deinen Namen ein.')
      return
    }
    setName(cleaned)
    saveName(cleaned)
    setBusy(true)
    setError(undefined)
    try {
      const { room_id, code } = await api.createRoom(cleaned, mode)
      saveRoom({ id: room_id, code })
      navigate(roomPath(code), { replace: true })
    } catch (reason) {
      setError(toGameError(reason).message)
      setBusy(false)
    }
  }

  return (
    <Screen
      title="Spiel erstellen"
      actions={
        <Button type="submit" form="erstellen" disabled={busy}>
          {busy ? 'Raum wird geöffnet …' : 'Raum öffnen'}
        </Button>
      }
    >
      <form id="erstellen" noValidate onSubmit={(event) => void submit(event)} className="space-y-7">
        {error && <Notice>{error}</Notice>}
        <Field
          label="Dein Name"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="nickname"
          enterKeyHint="done"
          error={nameError}
          onChange={(event) => {
            setName(event.target.value)
            setNameError(undefined)
          }}
        />
        <ModePicker value={mode} onChange={setMode} />
      </form>
    </Screen>
  )
}
