import { useState } from 'react'
import { Link } from '../app/Link'
import { paths, usePath } from '../app/router'
import { SmallButton } from '../components/Button'
import { toGameError } from '../game/errors'
import { accessApi } from './api'
import { refreshAccess, useAccess } from './useAccess'

const list = new Intl.ListFormat('de')
/** Mehr Namen passen nicht in den Hinweis. Dann soll der Besitzer sie erst ansehen. */
const MOST = 6

/** Zeigt dem Besitzer überall in der App, wer gerade vor der Tür steht. */
export function RequestBar({ className = 'px-[22px] pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3' }: { className?: string }) {
  const { access } = useAccess()
  const path = usePath()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const waiting = access?.owner ? access.waiting : []

  // In der Übersicht stehen dieselben Anfragen schon.
  if (waiting.length === 0 || path === paths.owner) return null

  const decide = async (allow: boolean) => {
    setBusy(true)
    setError(undefined)
    try {
      await accessApi.decide(waiting.map((person) => person.id), allow)
      await refreshAccess()
    } catch (reason) {
      setError(toGameError(reason).message)
    } finally {
      setBusy(false)
    }
  }

  const isOne = waiting.length === 1
  const isMany = waiting.length > MOST
  const wide = isOne ? '' : 'flex-1!'

  return (
    <section aria-label="Wartet auf Zugang" className={`bg-papier text-papier-tinte ${className}`}>
      <div className={isOne ? 'flex items-center justify-between gap-3' : 'space-y-2.5'}>
        <p role="status" className="min-w-0 text-lg leading-6 font-bold">
          {isMany ? `${waiting.length} Personen` : list.format(waiting.map((person) => person.name))} {isOne ? 'möchte' : 'möchten'} rein
        </p>
        <div className="flex flex-none gap-2">
          {isOne ? (
            <SmallButton disabled={busy} onClick={() => void decide(false)} className="border-2 border-papier-tinte/50">Nein</SmallButton>
          ) : (
            <Link to={paths.owner} className="flex min-h-11 flex-1 items-center justify-center rounded-knopf border-2 border-papier-tinte/50 px-3.5 font-extrabold">
              Ansehen
            </Link>
          )}
          {!isMany && (
            <SmallButton disabled={busy} onClick={() => void decide(true)} className={`bg-papier-tinte text-white ${wide}`}>
              {isOne ? 'Erlauben' : 'Alle erlauben'}
            </SmallButton>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-2 font-semibold">{error}</p>}
    </section>
  )
}
