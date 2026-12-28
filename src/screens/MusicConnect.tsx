import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { navigate, roomPath } from '../app/router'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { Screen } from '../components/Screen'
import { api } from '../game/api'
import { CODE_LENGTH, codeFromLink, isCompleteCode, normalizeCode } from '../game/entry'
import { toGameError } from '../game/errors'
import { saveRoom } from '../lib/savedRoom'

/** Macht dieses Handy zum Musik-Handy eines Spieltischs. Der QR-Code verbindet ohne weiteres Tippen. */
export function MusicConnect() {
  const [code, setCode] = useState(codeFromLink)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const connect = useCallback(async (wanted: string) => {
    if (!isCompleteCode(wanted)) {
      setError(`Der Code hat ${CODE_LENGTH} Buchstaben.`)
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      const room = await api.joinTable(wanted)
      saveRoom({ id: room.room_id, code: room.code })
      navigate(roomPath(room.code), { replace: true })
    } catch (reason) {
      setError(toGameError(reason).message)
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    const scanned = codeFromLink()
    if (scanned) void connect(scanned)
  }, [connect])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void connect(code)
  }

  return (
    <Screen
      title="Musik-Handy"
      intro="Dieses Handy spielt die Songs für den Spieltisch. Den Code zeigt das Tablet."
      actions={
        <Button type="submit" form="verbinden" disabled={busy}>
          {busy ? 'Wird verbunden …' : 'Verbinden'}
        </Button>
      }
    >
      <form id="verbinden" noValidate onSubmit={submit}>
        <Field
          label="Code"
          value={code}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          error={error}
          className="schrift-breit h-20! text-[40px]! tracking-[0.2em]"
          onChange={(event) => {
            setCode(normalizeCode(event.target.value))
            setError(undefined)
          }}
        />
      </form>
    </Screen>
  )
}
