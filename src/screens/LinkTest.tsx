import { useEffect, useState } from 'react'
import { describeReturn, saveDeparture, takeDeparture, type ReturnReport } from '../audio/departure'
import { serviceNames, testLinks, type Service } from '../audio/songLinks'
import { Screen } from '../components/Screen'

const pageId = `${Date.now()}-${Math.random()}`

const isInstalled =
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const buttons: { service: Service; className: string }[] = [
  { service: 'spotify', className: 'bg-gelb text-gelb-tinte' },
  { service: 'apple', className: 'bg-white text-kiste-dunkel' },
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
    <Screen
      title="Link-Test"
      intro="Tippe auf deinen Dienst und komm danach hierher zurück. Welcher Song es ist, steht absichtlich nicht da."
    >
      <div className="flex flex-col gap-3">
        {buttons.map(({ service, className }) => (
          <a
            key={service}
            href={testLinks[service]}
            rel="noreferrer"
            onClick={() => saveDeparture({ service, leftAt: Date.now(), pageId })}
            className={`flex min-h-16 items-center justify-center rounded-knopf px-5 text-xl font-extrabold active:translate-y-px ${className}`}
          >
            In {serviceNames[service]} öffnen
          </a>
        ))}
      </div>

      <section aria-live="polite" className="mt-6 rounded-knopf bg-kiste-dunkel p-5">
        <h2 className="text-lg font-extrabold">Ergebnis</h2>
        {report ? (
          <ul className="mt-2 space-y-1">
            <li>Dienst: {report.service}</li>
            <li>Weg für: {report.seconds} Sekunden</li>
            <li>Seite: {report.reloaded ? 'wurde neu geladen' : 'blieb offen'}</li>
            <li>Geöffnet: {isInstalled ? 'vom Home-Bildschirm' : 'im Browser'}</li>
          </ul>
        ) : (
          <p className="mt-2 text-kiste-hell">Erscheint, sobald du zurückkommst.</p>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-extrabold">Darauf achten</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-6 text-kiste-hell">
          <li>Ging die App direkt auf oder erst eine Webseite?</li>
          <li>Startete der Song von selbst oder musstest du auf Play tippen?</li>
          <li>Lief die Musik weiter, als du hierher zurückkamst?</li>
        </ol>
      </section>
    </Screen>
  )
}
