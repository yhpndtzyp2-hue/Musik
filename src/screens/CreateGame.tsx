import { useState, type FormEvent } from 'react'
import { navigate, roomPath } from '../app/router'
import { Button } from '../components/Button'
import { Choice } from '../components/Choice'
import { Field } from '../components/Field'
import { ModePicker } from '../components/ModePicker'
import { Notice } from '../components/Notice'
import { Screen } from '../components/Screen'
import { api } from '../game/api'
import { cleanName, NAME_MAX } from '../game/entry'
import { toGameError } from '../game/errors'
import type { MusicMode, RoomKind } from '../game/types'
import { loadName, saveName } from '../lib/savedName'
import { saveRoom } from '../lib/savedRoom'

const kinds: { value: RoomKind; title: string; text: string }[] = [
  { value: 'handys', title: 'Jeder am eigenen Handy', text: 'Alle raten gleichzeitig, jeder in seiner eigenen Kiste.' },
  { value: 'tisch', title: 'Spieltisch auf dem Tablet', text: 'Dieses Gerät liegt in der Mitte und ihr seid reihum dran. Ein zweites Handy spielt die Musik.' },
]

export function CreateGame() {
  const [kind, setKind] = useState<RoomKind>('handys')
  const [name, setName] = useState(loadName)
  const [mode, setMode] = useState<MusicMode>('wechsel')
  const [nameError, setNameError] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const cleaned = cleanName(name)
    if (kind === 'handys') {
      if (!cleaned) {
        setNameError('Gib zuerst deinen Namen ein.')
        return
      }
      setName(cleaned)
      saveName(cleaned)
    }
    setBusy(true)
    setError(undefined)
    try {
      const { room_id, code } = await (kind === 'tisch' ? api.createTable() : api.createRoom(cleaned, mode))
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
          {busy ? 'Einen Moment …' : kind === 'tisch' ? 'Spieltisch öffnen' : 'Raum öffnen'}
        </Button>
      }
    >
      <form id="erstellen" noValidate onSubmit={(event) => void submit(event)} className="space-y-7">
        {error && <Notice>{error}</Notice>}
        <Choice legend="Wie spielt ihr?" name="spielart" options={kinds} value={kind} onChange={setKind} />
        {kind === 'handys' && (
          <>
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
          </>
        )}
      </form>
    </Screen>
  )
}
