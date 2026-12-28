import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Button, SmallButton } from '../components/Button'
import { QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { toGameError } from '../game/errors'
import { accessApi } from './api'
import { lastVisit } from './lastVisit'
import type { AccessEntry } from './types'
import { refreshAccess, useAccess } from './useAccess'

/** Alle Geräte, die rein dürfen, rein wollen oder abgelehnt sind. */
export function AccessList() {
  const { access } = useAccess()
  const [entries, setEntries] = useState<AccessEntry[]>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  /** Zum Sperren tippt man zweimal, damit es nicht aus Versehen passiert. */
  const [asking, setAsking] = useState<string>()

  const load = useCallback(async () => {
    try {
      setEntries(await accessApi.list())
    } catch (reason) {
      setError(toGameError(reason).message)
    }
  }, [])

  // Neue Anfragen kommen über die regelmäßige Nachfrage herein.
  const waitingNow = access?.waiting
  useEffect(() => void load(), [load, waitingNow])

  useEffect(() => {
    if (!asking) return
    const timer = setTimeout(() => setAsking(undefined), 4000)
    return () => clearTimeout(timer)
  }, [asking])

  const decide = async (ids: string[], allow: boolean) => {
    setBusy(true)
    setError(undefined)
    setAsking(undefined)
    try {
      await accessApi.decide(ids, allow)
      await refreshAccess()
    } catch (reason) {
      setError(toGameError(reason).message)
    } finally {
      await load()
      setBusy(false)
    }
  }

  if (!entries) return error ? <Notice>{error}</Notice> : <p role="status" className="text-lg">Wird geladen …</p>

  const waiting = entries.filter((entry) => entry.status === 'waiting').reverse()
  const allowed = entries.filter((entry) => entry.status === 'allowed')
  const denied = entries.filter((entry) => entry.status === 'denied')

  return (
    <div className="space-y-8">
      {error && <Notice>{error}</Notice>}

      <section aria-label="Offene Anfragen">
        <h2 className="mb-3 text-xl font-extrabold">Möchte rein</h2>
        {waiting.length === 0 && (
          <p className="text-lg leading-6 text-kiste-hell">Gerade niemand. Wer die Seite öffnet, kann mit seinem Namen anfragen und erscheint dann hier.</p>
        )}
        <ul className="space-y-1.5">
          {waiting.map((entry) => (
            <Row key={entry.id} name={entry.name} look="bg-papier text-papier-tinte">
              <SmallButton disabled={busy} aria-label={`${entry.name} ablehnen`} onClick={() => void decide([entry.id], false)} className="border-2 border-papier-tinte/50">Nein</SmallButton>
              <SmallButton disabled={busy} aria-label={`${entry.name} erlauben`} onClick={() => void decide([entry.id], true)} className="bg-papier-tinte text-white">Erlauben</SmallButton>
            </Row>
          ))}
        </ul>
        {waiting.length > 1 && (
          <div className="mt-3 space-y-2.5">
            <Button disabled={busy} onClick={() => void decide(waiting.map((entry) => entry.id), true)} className="w-full">
              Alle {waiting.length} erlauben
            </Button>
            <QuietButton disabled={busy} onClick={() => void decide(waiting.map((entry) => entry.id), false)}>
              Alle {waiting.length} ablehnen
            </QuietButton>
          </div>
        )}
      </section>

      <section aria-label="Haben Zugang">
        <h2 className="mb-3 text-xl font-extrabold">Darf rein</h2>
        <ul className="space-y-1.5">
          {allowed.map((entry) => (
            <Row
              key={entry.id}
              name={entry.name}
              note={entry.me ? 'Dieses Gerät' : `${entry.owner && entry.name !== 'Besitzer' ? 'Besitzer, zuletzt' : 'Zuletzt'} da: ${lastVisit(entry.last_seen)}`}
              look="bg-kiste-dunkel"
            >
              {!entry.me && (
                <SmallButton
                  disabled={busy}
                  aria-label={asking === entry.id ? `${entry.name} wirklich sperren` : `${entry.name} sperren`}
                  onClick={() => (asking === entry.id ? void decide([entry.id], false) : setAsking(entry.id))}
                  className={asking === entry.id ? 'bg-white text-kiste-dunkel' : 'border-2 border-kiste-hell/50 text-kiste-hell'}
                >
                  {asking === entry.id ? 'Wirklich?' : 'Sperren'}
                </SmallButton>
              )}
            </Row>
          ))}
        </ul>
      </section>

      {denied.length > 0 && (
        <section aria-label="Abgelehnt">
          <h2 className="mb-3 text-xl font-extrabold">Darf nicht rein</h2>
          <ul className="space-y-1.5">
            {denied.map((entry) => (
              <Row key={entry.id} name={entry.name} look="bg-kiste-dunkel">
                <SmallButton disabled={busy} aria-label={`${entry.name} doch erlauben`} onClick={() => void decide([entry.id], true)} className="border-2 border-kiste-hell/50 text-kiste-hell">
                  Doch erlauben
                </SmallButton>
              </Row>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Row({ name, note, look, children }: { name: string; note?: string; look: string; children: ReactNode }) {
  return (
    <li className={`flex min-h-16 items-center justify-between gap-3 rounded-huelle py-2 pr-2.5 pl-4 ${look}`}>
      <span className="min-w-0">
        <span className="block truncate text-xl leading-7 font-extrabold">{name}</span>
        {note && <span className="block leading-5">{note}</span>}
      </span>
      <span className="flex flex-none gap-2">{children}</span>
    </li>
  )
}
