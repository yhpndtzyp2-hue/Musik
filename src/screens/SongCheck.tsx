import { useRef, useState } from 'react'
import { paths } from '../app/router'
import { Button } from '../components/Button'
import { QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { Screen } from '../components/Screen'
import { YouTubeConsent } from '../components/YouTubeConsent'
import { useWakeLock } from '../lib/useWakeLock'
import { hasYouTubeConsent } from '../lib/youtubeConsent'
import type { Ending } from '../songs/checkAll'
import { useSongCheck } from '../songs/useSongCheck'

const problems: Partial<Record<Ending, string>> = {
  'startet-nicht': 'Die Videos starten nicht von selbst. Schalte den Stromsparmodus aus, prüfe dein Internet und mach dann weiter.',
  'youtube-streikt': 'YouTube spielt gerade gar nichts mehr ab. Warte ein paar Minuten und mach dann weiter.',
  angehalten: 'Angehalten. Du kannst jederzeit weitermachen, Geprüftes bleibt abgehakt.',
}

/** Nur für den Besitzer: spielt jedes Video kurz an, damit gesperrte nicht mehr im Spiel landen. */
export function SongCheck() {
  const frame = useRef<HTMLDivElement>(null)
  const [consent, setConsent] = useState(hasYouTubeConsent)
  const { state, progress, ending, error, start, stop, recheck } = useSongCheck(frame)
  useWakeLock()

  const total = state?.total ?? 0
  const done = progress?.done ?? total - (state?.open.length ?? 0)
  const blocked = progress?.blocked ?? state?.blocked ?? 0
  const isFinished = state !== undefined && state.open.length === 0 && state.retry.length === 0
  const notice = error ?? (progress ? undefined : ending && problems[ending])

  return (
    <Screen
      back={paths.owner}
      title="Lieder prüfen"
      intro="Dein Handy spielt jedes Lied kurz und stumm an. Was gesperrt ist, kommt im Spiel nicht mehr vor."
      actions={
        !state || !consent ? undefined : progress ? (
          <Button onClick={stop}>Anhalten</Button>
        ) : isFinished ? undefined : (
          <Button onClick={() => void start()}>{done === 0 ? 'Prüfung starten' : 'Weiter prüfen'}</Button>
        )
      }
    >
      <div className="space-y-6">
        {notice && <Notice>{notice}</Notice>}
        {!state && !error && <p role="status" className="text-lg">Einen Moment …</p>}
        {!consent && <YouTubeConsent onAccept={() => setConsent(true)} />}

        {/* Oben, damit es immer zu sehen ist. Das iPhone spielt nur ab, was auf dem Bildschirm steht. */}
        <div ref={frame} className={`-mx-[22px] aspect-video min-h-[200px] bg-vinyl [&>iframe]:block [&>iframe]:size-full ${progress ? '' : 'hidden'}`} />

        {state && consent && (
          <>
            <section aria-label="Stand">
              <p role="status" className="text-[26px] leading-8 font-extrabold">
                {isFinished ? `${total - blocked} Lieder laufen` : `${done} von ${total} geprüft`}
              </p>
              <div aria-hidden="true" className="mt-3 h-3 overflow-hidden rounded-knopf bg-kiste-dunkel">
                <div className="h-full bg-gelb transition-[width] duration-300" style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }} />
              </div>
              <p className="mt-3 text-lg leading-6 text-kiste-hell">
                {blocked === 0 ? 'Bisher ist keins gesperrt.' : blocked === 1 ? 'Eins ist gesperrt und kommt nicht mehr vor.' : `${blocked} sind gesperrt und kommen nicht mehr vor.`}
                {progress?.second && ' Die gesperrten bekommen gerade einen zweiten Versuch.'}
                {progress?.minutesLeft && ` Es dauert noch etwa ${progress.minutesLeft} ${progress.minutesLeft === 1 ? 'Minute' : 'Minuten'}.`}
              </p>
            </section>
            {progress && <p className="rounded-knopf bg-kiste-dunkel p-4 text-lg leading-6 font-semibold">Lass die Seite offen, bis alles geprüft ist, und wechsle nicht in eine andere App.</p>}
          </>
        )}

        {isFinished && consent && !progress && (
          <div className="space-y-2.5">
            {blocked > 0 && <QuietButton onClick={() => void recheck(true)}>Gesperrte noch mal prüfen</QuietButton>}
            <QuietButton onClick={() => void recheck(false)}>Alle noch mal prüfen</QuietButton>
          </div>
        )}
      </div>
    </Screen>
  )
}
