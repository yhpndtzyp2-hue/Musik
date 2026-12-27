import { useEffect, useState } from 'react'
import { describeReturn, saveDeparture, takeDeparture, type ReturnReport } from '../audio/departure'
import { serviceNames, testLinks, type Service } from '../audio/songLinks'

const pageId = `${Date.now()}-${Math.random()}`

const isInstalled =
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const buttons: { service: Service; className: string }[] = [
  { service: 'spotify', className: 'bg-emerald-400 active:bg-emerald-300' },
  { service: 'apple', className: 'bg-rose-400 active:bg-rose-300' },
]

export function LinkTest() {
  const [report, setReport] = useState<ReturnReport | null>(null)

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible') return
      const departure = takeDeparture()
      if (departure) setReport(describeReturn(departure, Date.now(), pageId))
    }
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [])

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <header>
        <h1 className="text-3xl font-bold">Link-Test</h1>
        <p className="mt-2 text-slate-300">
          Tippe auf deinen Dienst und komm danach hierher zurück. Welcher Song es ist, steht
          absichtlich nicht da.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        {buttons.map(({ service, className }) => (
          <a
            key={service}
            href={testLinks[service]}
            rel="noreferrer"
            onClick={() => saveDeparture({ service, leftAt: Date.now(), pageId })}
            className={`rounded-2xl px-5 py-4 text-center text-lg font-semibold text-slate-950 ${className}`}
          >
            In {serviceNames[service]} öffnen
          </a>
        ))}
      </div>

      <section aria-live="polite" className="rounded-2xl bg-slate-800 p-5">
        <h2 className="font-semibold">Ergebnis</h2>
        {report ? (
          <ul className="mt-2 space-y-1 text-slate-200">
            <li>Dienst: {report.service}</li>
            <li>Weg für: {report.seconds} Sekunden</li>
            <li>Seite: {report.reloaded ? 'wurde neu geladen' : 'blieb offen'}</li>
            <li>Geöffnet: {isInstalled ? 'vom Home-Bildschirm' : 'im Browser'}</li>
          </ul>
        ) : (
          <p className="mt-2 text-slate-300">Erscheint, sobald du zurückkommst.</p>
        )}
      </section>

      <section>
        <h2 className="font-semibold">Darauf achten</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-300">
          <li>Ging die App direkt auf oder erst eine Webseite?</li>
          <li>Startete der Song von selbst oder musstest du auf Play tippen?</li>
          <li>Lief die Musik weiter, als du hierher zurückkamst?</li>
        </ol>
      </section>
    </main>
  )
}
