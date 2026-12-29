import { useEffect, useState } from 'react'
import { RequestBar } from '../access/RequestBar'
import { Button } from '../components/Button'
import { EndingPicker } from '../components/EndingPicker'
import { LeaveButton } from '../components/LeaveButton'
import { MusicPicker } from '../components/MusicPicker'
import { Notice } from '../components/Notice'
import { Stepper } from '../components/Stepper'
import { api } from '../game/api'
import { cleanName, NAME_MAX } from '../game/entry'
import { validCategories } from '../game/settings'
import { limits } from '../game/types'
import { useAction } from '../game/useAction'
import { loadTable, saveTable } from '../lib/savedTable'
import type { RoomViewProps } from '../screens/Lobby'
import { MAX_SEATS, MIN_SEATS, places, type Place } from './layout'
import { MusicPhoneCard } from './MusicPhoneCard'

const counts = Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, index) => MIN_SEATS + index)
const fallback = (seat: number) => `Person ${seat + 1}`

/** Wo das Namensfeld am gezeichneten Tisch sitzt, in Prozent der Tischfläche. */
function spot({ side, index, of }: Place): { left: string; top: string } {
  const along = ((index + 0.5) / of) * 100
  if (side === 'left') return { left: '0%', top: '50%' }
  if (side === 'right') return { left: '100%', top: '50%' }
  return { left: `${side === 'bottom' ? 100 - along : along}%`, top: side === 'bottom' ? '100%' : '0%' }
}

/** Tisch vorbereiten: wie viele, welche Musik, wann ist Schluss, wer sitzt wo, welches Handy spielt. */
export function TableSetup({ state, offline, refresh, onLeave }: RoomViewProps) {
  const { room } = state
  const { busy, error, run } = useAction(refresh)
  const [settings, setSettings] = useState(loadTable)
  const [nameError, setNameError] = useState<string>()
  const { count, names } = settings
  const categories = validCategories(settings.categories, state.categories ?? [])
  useEffect(() => saveTable(settings), [settings])

  const change = (part: Partial<typeof settings>) => {
    setNameError(undefined)
    setSettings((old) => ({ ...old, ...part }))
  }

  const start = () => {
    const final = names.slice(0, count).map((name, seat) => cleanName(name) || fallback(seat))
    if (new Set(final.map((name) => name.toLowerCase())).size < count) {
      setNameError('Zwei Namen sind gleich. Gib jedem einen eigenen.')
      return
    }
    void run(() => api.startTable(room.id, final, { ...settings, categories }))
  }

  const problem = nameError ?? error ?? (offline ? 'Keine Verbindung. Wir versuchen es weiter.' : undefined)

  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-2">
      {/* Hochkant liegt der Knopf unter allem, quer nur unter der linken Hälfte. */}
      <div className="contents lg:flex lg:flex-col">
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-[22px] pt-[calc(env(safe-area-inset-top)+1.75rem)] pb-[calc(env(safe-area-inset-bottom)+1.75rem)] lg:px-10">
          <RequestBar className="rounded-knopf px-4 py-3" />
          <h1 className="schrift-breit text-[clamp(40px,5vw,54px)] leading-none">Spieltisch</h1>

          <fieldset className="min-w-0">
            <legend className="mb-2 text-lg font-bold">Wie viele spielen mit?</legend>
            <div className="grid grid-cols-7 gap-1.5">
              {counts.map((each) => (
                <label key={each} className="flex h-14 cursor-pointer items-center justify-center rounded-knopf bg-kiste-dunkel text-[26px] font-black has-checked:bg-gelb has-checked:text-gelb-tinte has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-white">
                  <input type="radio" name="personen" value={each} checked={count === each} onChange={() => change({ count: each })} className="sr-only" />
                  {each}
                </label>
              ))}
            </div>
          </fieldset>

          <MusicPicker categories={state.categories} value={categories} onChange={(next) => change({ categories: next })} />
          <EndingPicker value={settings} hint="Jeder ist pro Runde einmal dran" onChange={change} />
          <Stepper label="Zeit pro Song" unit="Sek." value={settings.seconds} {...limits.seconds} onChange={(seconds) => change({ seconds })} />
          <LeaveButton label="Tisch schließen" confirm="Wirklich schließen?" disabled={busy} onLeave={() => void run(onLeave)} />
        </main>
        <footer className="sticky bottom-0 z-20 order-last bg-kiste-dunkel pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
          <div className="mx-auto max-w-xl space-y-3 px-[22px] lg:px-10">
            {problem && <Notice>{problem}</Notice>}
            <Button className="w-full" disabled={busy || !room.music_user} onClick={start}>
              {room.music_user ? 'Spiel starten' : 'Erst das Musik-Handy verbinden'}
            </Button>
          </div>
        </footer>
      </div>

      <section aria-labelledby="wer-sitzt-wo" className="flex flex-col bg-[#101d66] px-[22px] pt-10 pb-10 lg:sticky lg:top-0 lg:min-h-dvh lg:self-start lg:px-10">
        <div className="mx-auto w-full max-w-[532px]">
          <h2 id="wer-sitzt-wo" className="text-[26px] leading-8 font-extrabold">Wer sitzt wo?</h2>
          <p className="text-lg text-kiste-hell">Tippe auf einen Platz und schreib den Namen.</p>
        </div>
        <div className="flex flex-1 items-center justify-center py-14">
          <div className="relative mx-[16%] aspect-[4/3] w-full max-w-[460px] rounded-[18px] bg-kiste">
            <svg aria-hidden="true" viewBox="0 0 280 280" className="absolute top-1/2 left-1/2 w-[34%] -translate-1/2">
              <circle cx="140" cy="140" r="139" fill="#17151A" />
              {[124, 110, 96, 82].map((r) => <circle key={r} cx="140" cy="140" r={r} fill="none" stroke="#3A3640" strokeWidth="2" />)}
              <circle cx="140" cy="140" r="58" fill="#FFB81F" />
            </svg>
            {places(count).map((place, seat) => (
              <input
                key={seat}
                type="text"
                aria-label={`Name von Platz ${seat + 1}`}
                placeholder={fallback(seat)}
                value={names[seat]}
                maxLength={NAME_MAX}
                autoComplete="off"
                enterKeyHint="done"
                onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
                onChange={(event) => change({ names: names.map((name, other) => (other === seat ? event.target.value : name)) })}
                style={{ ...spot(place), width: place.of === 3 ? '31%' : '36%' }}
                className="absolute h-14 -translate-1/2 rounded-knopf bg-white px-1 text-center text-lg font-extrabold text-vinyl placeholder:font-semibold placeholder:text-[#5b5866] lg:text-xl"
              />
            ))}
          </div>
        </div>
        <div className="mx-auto w-full max-w-[532px]">
          <MusicPhoneCard state={state} />
        </div>
      </section>
    </div>
  )
}
