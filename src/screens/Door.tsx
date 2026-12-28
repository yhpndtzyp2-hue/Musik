import { useState, type FormEvent } from 'react'
import { accessApi } from '../access/api'
import { refreshAccess, useAccess } from '../access/useAccess'
import { Link } from '../app/Link'
import { paths } from '../app/router'
import { Button } from '../components/Button'
import { Cover } from '../components/Cover'
import { Field } from '../components/Field'
import { cleanName, NAME_MAX } from '../game/entry'
import { toGameError } from '../game/errors'
import { loadName, saveName } from '../lib/savedName'

/** Das Einzige, was man ohne Zugang sieht. Nach der Freigabe erscheint von selbst die gewünschte Seite. */
export function Door() {
  const { access, offline } = useAccess()

  if (!access) {
    return <Cover text={offline ? 'Keine Verbindung zum Server. Wir versuchen es weiter.' : 'Einen Moment …'} />
  }

  return (
    <Cover text="Dieses Spiel ist privat.">
      {/* Auf Packpapier wäre das helle Rot der Fehlermeldungen nicht lesbar. */}
      <section className="mx-2 rounded-t-huelle bg-papier px-5 pt-5 pb-7 text-papier-tinte shadow-huelle [--color-fehler:var(--color-papier-tinte)]">
        {access.status === 'waiting' ? (
          <div role="status">
            <h2 className="text-[26px] leading-8 font-extrabold">Angefragt als {access.name}</h2>
            <p className="mt-2 text-lg leading-6 font-medium">
              Sobald der Besitzer zustimmt, geht es hier von selbst weiter. Lass die Seite so lange offen.
            </p>
          </div>
        ) : access.status === 'denied' ? (
          <div role="status">
            <h2 className="text-[26px] leading-8 font-extrabold">Kein Zugang</h2>
            <p className="mt-2 text-lg leading-6 font-medium">
              Der Besitzer hat dich nicht freigegeben. War das ein Versehen? Dann sprich ihn an, er kann es ändern.
            </p>
          </div>
        ) : (
          <RequestForm />
        )}
        {offline && <p className="mt-3 font-bold">Keine Verbindung zum Server. Wir versuchen es weiter.</p>}
      </section>
      <Link
        to={paths.owner}
        className="block rounded-t-huelle bg-[#F4F1FF] px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1.75rem)] text-xl leading-7 font-extrabold text-[#241A52] shadow-huelle active:brightness-95"
      >
        Ich bin der Besitzer
      </Link>
    </Cover>
  )
}

function RequestForm() {
  const [name, setName] = useState(loadName)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const cleaned = cleanName(name)
    if (!cleaned) {
      setError('Gib deinen Namen ein, damit der Besitzer dich erkennt.')
      return
    }
    setName(cleaned)
    saveName(cleaned)
    setBusy(true)
    setError(undefined)
    try {
      await accessApi.request(cleaned)
      await refreshAccess()
    } catch (reason) {
      setError(toGameError(reason).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      <div>
        <h2 className="text-[26px] leading-8 font-extrabold">Wer bist du?</h2>
        <p className="mt-1 text-lg leading-6 font-medium">Sag deinen Namen, dann kann dich der Besitzer reinlassen.</p>
      </div>
      <Field
        label="Dein Name"
        value={name}
        maxLength={NAME_MAX}
        autoComplete="nickname"
        enterKeyHint="send"
        error={error}
        onChange={(event) => {
          setName(event.target.value)
          setError(undefined)
        }}
      />
      <Button type="submit" disabled={busy} className="w-full bg-papier-tinte! text-white!">
        {busy ? 'Einen Moment …' : 'Zugang anfragen'}
      </Button>
    </form>
  )
}
