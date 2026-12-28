import { useState, type FormEvent } from 'react'
import { navigate, paths, roomPath } from '../app/router'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { Notice } from '../components/Notice'
import { Screen } from '../components/Screen'
import { api } from '../game/api'
import { cleanName, CODE_LENGTH, codeFromLink, isCompleteCode, NAME_MAX, normalizeCode } from '../game/entry'
import { toGameError } from '../game/errors'
import { loadName, saveName } from '../lib/savedName'
import { saveRoom } from '../lib/savedRoom'

export function JoinGame() {
  const [code, setCode] = useState(codeFromLink)
  const [name, setName] = useState(loadName)
  const [errors, setErrors] = useState<{ code?: string | undefined; name?: string | undefined; other?: string }>({})
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const cleaned = cleanName(name)
    const next: typeof errors = {}
    if (!isCompleteCode(code)) next.code = `Der Code hat ${CODE_LENGTH} Buchstaben.`
    if (!cleaned) next.name = 'Gib deinen Namen ein.'
    setErrors(next)
    if (next.code || next.name) return
    setName(cleaned)
    saveName(cleaned)
    setBusy(true)
    try {
      const room = await api.joinRoom(code, cleaned)
      saveRoom({ id: room.room_id, code: room.code })
      navigate(roomPath(room.code), { replace: true })
    } catch (reason) {
      const { key, message } = toGameError(reason)
      // Der Code gehört zu einem Spieltisch, dort fehlt nur das Musik-Handy.
      if (key === 'is_table') return navigate(`${paths.music}?code=${code}`, { replace: true })
      setErrors(key === 'room_not_found' ? { code: message } : key === 'name_taken' ? { name: message } : { other: message })
      setBusy(false)
    }
  }

  return (
    <Screen
      title="Spiel beitreten"
      intro="Den Code zeigt das Gerät, das den Raum geöffnet hat."
      actions={
        <Button type="submit" form="beitreten" disabled={busy}>
          {busy ? 'Einen Moment …' : 'Beitreten'}
        </Button>
      }
    >
      <form id="beitreten" noValidate onSubmit={(event) => void submit(event)} className="space-y-7">
        {errors.other && <Notice>{errors.other}</Notice>}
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
          }}
        />
      </form>
    </Screen>
  )
}
