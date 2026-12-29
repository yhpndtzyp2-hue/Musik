import { useEffect, useRef, useState } from 'react'
import { ArrowButton, Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { Timeline } from '../components/Timeline'
import { isCorrectPosition, type SongCard } from '../game/timeline'
import { scrollBehavior } from '../lib/motion'

/** Feste Übungskarten. Die echte Songliste liegt später nur in der Datenbank. */
const cards: SongCard[] = [
  { year: 1967, title: 'Respect', artist: 'Aretha Franklin' },
  { year: 1983, title: '99 Luftballons', artist: 'Nena' },
  { year: 2013, title: 'Get Lucky', artist: 'Daft Punk' },
]
const practice: SongCard = { year: 1997, title: 'Bitter Sweet Symphony', artist: 'The Verve' }

export function HowTo() {
  const [position, setPosition] = useState(0)
  const [checked, setChecked] = useState(false)
  const result = useRef<HTMLElement>(null)

  useEffect(() => {
    if (checked) result.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
  }, [checked])

  const correct = isCorrectPosition(cards.map((card) => card.year), position, practice.year)
  const sorted = [...cards, practice].sort((a, b) => a.year - b.year)

  return (
    <Screen
      title="So geht’s"
      actions={
        checked ? (
          <Button
            onClick={() => {
              setPosition(0)
              setChecked(false)
            }}
          >
            Noch mal üben
          </Button>
        ) : (
          <>
            <ArrowButton
              direction="up"
              aria-label="Eine Lücke nach oben, früher"
              disabled={position === 0}
              onClick={() => setPosition(position - 1)}
            />
            <ArrowButton
              direction="down"
              aria-label="Eine Lücke nach unten, später"
              disabled={position === cards.length}
              onClick={() => setPosition(position + 1)}
            />
            <Button onClick={() => setChecked(true)}>Einsortieren</Button>
          </>
        )
      }
    >
      <ol className="list-decimal space-y-2 pl-6 text-[17px] leading-6 marker:font-extrabold">
        <li>Der DJ spielt einen Song ab. Den Titel sieht nur er.</li>
        <li>Alle anderen stecken den Song in ihre Kiste: oben alt, unten neu.</li>
        <li>Stimmt die Stelle, behältst du die Platte. Sonst ist sie weg.</li>
        <li>Je nach Einstellung gewinnt, wer nach der letzten Runde die meisten Platten hat oder wer zuerst zehn hat.</li>
      </ol>
      <p className="mt-4 text-[17px] leading-6">
        <b>Welche Musik?</b> Das stellt ihr vor dem Start ein: bunt gemischt oder zum Beispiel nur Deutschrap.
      </p>
      <p className="mt-4 text-[17px] leading-6">
        <b>Kurz unterbrechen?</b> Tippe auf Pause. Musik und Zeit bleiben für alle stehen, bis jemand weiterspielt.
      </p>
      <p className="mt-4 text-[17px] leading-6">
        Am <b>Spieltisch</b> liegt ein Tablet in der Mitte und ein Handy spielt die Musik. Dort sortiert immer nur ein, wer dran ist: links alt, rechts neu.
      </p>

      <section ref={result} className="mt-8 scroll-mt-5">
        <h2 className="text-xl font-extrabold">{checked ? (correct ? 'Passt genau rein' : 'Knapp daneben') : 'Probier es aus'}</h2>
        <p role="status" className="mt-1 mb-4 text-kiste-hell">
          {checked
            ? `„${practice.title}“ ist von ${practice.year}. ${correct ? 'Du behältst die Platte.' : 'Hier siehst du, wo die Platte hingehört.'}`
            : `Stell dir vor, du hörst „${practice.title}“ von ${practice.artist}. Zieh die Platte, tippe auf eine Stelle oder nimm die Pfeile.`}
        </p>
        <div className="-mx-1">
          {checked ? <Timeline cards={sorted} /> : <Timeline cards={cards} position={position} onMove={setPosition} />}
        </div>
      </section>
    </Screen>
  )
}
