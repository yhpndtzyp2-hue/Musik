import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Vinyl } from '../components/Vinyl'
import { describePosition, type SongCard } from '../game/timeline'
import type { Card, PlayerInfo, RoomInfo, RoundInfo } from '../game/types'
import { alongSeat, cardWidth, type Box } from './layout'
import { Sleeve } from './Sleeve'

const PAD = 24
const GAP = 6
const CARD = 146
/** Breite des gesuchten Songs, damit er sich gut greifen lässt. */
const SONG = 186
const HEIGHT = 156
/** So lange darf der Start der Musik dauern, dann kommt ein Hinweis. */
const PATIENCE = 8000

interface Props {
  player: PlayerInfo
  cards: readonly Card[]
  room: RoomInfo
  round: RoundInfo
  box: Box
  /** Drehung und Größe auf dem Bildschirm, zum Umrechnen beim Ziehen. */
  screen: { rotation: number; scale: number }
  seatCount: number
  next: PlayerInfo
  secondsLeft: number | null
  /** Fehler oder fehlende Verbindung, steht statt des Standes da. */
  problem: string | null
  busy: boolean
  onPlace: (position: number) => void
  onContinue: () => void
}

type Item =
  | { kind: 'card'; card: Card; index: number }
  | { kind: 'open' }
  | { kind: 'kept' | 'lost' | 'missed'; card: SongCard }
  | { kind: 'slot' }

/** Die Person, die dran ist: große Reihe von links alt nach rechts neu. */
export function TurnSeat({ player, cards, room, round, box, screen, seatCount, next, secondsLeft, problem, busy, onPlace, onContinue }: Props) {
  const isClosed = round.status === 'closed'
  const result = round.results?.[player.id]
  const others = cards.filter((card) => card.round !== round.number)
  const [chosen, setChosen] = useState(() => Math.ceil(others.length / 2))
  const position = round.my_position ?? chosen
  const canMove = !isClosed && round.my_position === null && secondsLeft !== 0 && !busy

  const isWaiting = round.status === 'waiting'
  const [isLate, setIsLate] = useState(false)
  useEffect(() => {
    setIsLate(false)
    if (!isWaiting) return
    const timer = setTimeout(() => setIsLate(true), PATIENCE)
    return () => clearTimeout(timer)
  }, [isWaiting])

  // Reihe zusammensetzen: eigene Karten, dazu der gesuchte oder aufgelöste Song.
  const items: Item[] = others.map((card, index) => ({ kind: 'card', card, index }))
  if (!isClosed) items.splice(position, 0, { kind: 'open' })
  else if (round.song) {
    const song = round.song
    const right = others.filter((card) => card.year <= song.year).length
    if (result) items.splice(position, 0, { kind: 'kept', card: song })
    else if (result === undefined) items.splice(right, 0, { kind: 'missed', card: song })
    else {
      items.splice(right, 0, { kind: 'slot' })
      items.splice(position > right ? position + 1 : position, 0, { kind: 'lost', card: song })
    }
  }

  const isNarrow = box.length < 900
  const arrow = isNarrow ? 64 : 84
  const available = box.length - 2 * PAD - (isClosed ? 0 : 2 * (arrow + 16))
  const special = items.reduce((sum, item) => sum + (item.kind === 'card' ? 0 : (item.kind === 'slot' ? CARD : SONG) + 3 * GAP), 0)
  const width = cardWidth(available - special, others.length, CARD, GAP)
  let x = 0
  const placed = items.map((item) => {
    const margin = item.kind === 'card' ? 0 : GAP
    const size = item.kind === 'card' ? width : item.kind === 'slot' ? CARD : SONG
    const left = x + margin
    x = left + size + margin + GAP
    return { item, left, size }
  })
  const offset = (available - (x - GAP)) / 2

  const grabbed = useRef<{ x: number; y: number; position: number } | null>(null)
  const drag = (event: PointerEvent) => {
    const from = grabbed.current
    if (!from || !canMove) return
    const moved = alongSeat(event.clientX - from.x, event.clientY - from.y, screen.rotation) / screen.scale
    setChosen(Math.max(0, Math.min(others.length, Math.round(from.position + moved / (width + GAP)))))
  }

  const count = cards.length
  const karten = `${count} ${count === 1 ? 'Karte' : 'Karten'}`
  const title = !isClosed ? `${player.name} ist dran` : result ? 'Richtig!' : result === false ? 'Leider falsch' : 'Zeit ist um'
  const standing =
    room.target_cards === null
      ? `${karten}, Runde ${Math.ceil(round.number / seatCount)} von ${room.rounds_total}`
      : `${count} von ${room.target_cards} Karten`
  const info =
    problem ??
    (isClosed
      ? result
        ? room.target_cards !== null && round.is_last ? `${player.name} hat ${karten} und gewinnt` : `${player.name} hat jetzt ${karten}`
        : `Karte kommt weg, ${player.name} bleibt bei ${count}`
      : isWaiting
        ? isLate ? 'Tippt am Musik-Handy auf Play' : 'Der Song startet gleich'
        : standing)

  const arrowButton = (step: -1 | 1) => (
    <button
      type="button"
      aria-label={step < 0 ? 'Weiter nach links, früher' : 'Weiter nach rechts, später'}
      disabled={!canMove || (step < 0 ? position === 0 : position === others.length)}
      onClick={() => setChosen(position + step)}
      style={{ width: arrow, height: HEIGHT }}
      className="absolute bottom-0 flex items-center justify-center rounded-knopf bg-kiste active:brightness-110 disabled:opacity-40 first:left-0 last:right-0"
    >
      <svg aria-hidden="true" width="48" height="48" viewBox="0 0 40 40" fill="none" stroke="#fff" strokeWidth="6">
        <path d={step < 0 ? 'M26 6 12 20l14 14' : 'M14 6l14 14-14 14'} />
      </svg>
    </button>
  )

  return (
    <div className="flex h-full flex-col justify-between px-6 pt-3 pb-[18px]">
      <div className="flex items-baseline justify-between gap-6">
        <h1 className={`schrift-breit min-w-0 truncate text-gelb ${isNarrow ? 'text-[38px]' : 'text-[46px]'} leading-[50px]`}>{title}</h1>
        <p role="status" className="flex-none text-xl font-semibold text-kiste-hell">{info}</p>
      </div>

      <div className="relative" style={{ height: HEIGHT + 20 }}>
        {!isClosed && arrowButton(-1)}
        <ol
          aria-label={`Reihe von ${player.name}`}
          className="absolute inset-y-0"
          style={{ left: isClosed ? 0 : arrow + 16, width: available }}
        >
          {placed.map(({ item, left, size }) => {
            const isSong = item.kind !== 'card' && item.kind !== 'slot'
            return (
              <li
                key={item.kind === 'card' ? `${item.card.year}-${item.card.title}` : item.kind === 'slot' ? 'luecke' : 'song'}
                className="absolute bottom-0 left-0 transition-transform duration-300 ease-out motion-reduce:transition-none"
                style={{ transform: `translateX(${offset + left}px)`, width: size, zIndex: isSong ? 1 : 0 }}
              >
                {item.kind === 'card' && (
                  <Sleeve
                    card={item.card}
                    width={size}
                    height={HEIGHT}
                    onClick={() => canMove && setChosen(item.index >= position ? item.index + 1 : item.index)}
                  />
                )}
                {item.kind === 'slot' && (
                  <p style={{ height: HEIGHT }} className="flex items-center justify-center rounded-huelle border-3 border-dashed border-kiste-hell p-3 text-center text-[17px] leading-[22px] font-bold">
                    Hier wäre es richtig gewesen
                  </p>
                )}
                {(item.kind === 'kept' || item.kind === 'lost' || item.kind === 'missed') && (
                  <Sleeve
                    card={item.card}
                    width={size}
                    height={HEIGHT + 20}
                    className={item.kind === 'kept' ? 'outline-5 outline-white' : item.kind === 'lost' ? '-rotate-5' : 'outline-3 outline-white outline-dashed'}
                  />
                )}
                {item.kind === 'open' && (
                  <div
                    onPointerDown={(event) => {
                      if (!canMove) return
                      event.currentTarget.setPointerCapture(event.pointerId)
                      grabbed.current = { x: event.clientX, y: event.clientY, position }
                    }}
                    onPointerMove={drag}
                    onPointerUp={() => (grabbed.current = null)}
                    onPointerCancel={() => (grabbed.current = null)}
                    style={{ height: HEIGHT + 20 }}
                    className="relative cursor-grab touch-none overflow-hidden rounded-huelle bg-papier p-3.5 text-papier-tinte outline-5 outline-gelb"
                  >
                    <Vinyl label="#FFFFFF" className="absolute top-[74px] left-[62px] w-[150px]" />
                    <p className="relative text-2xl leading-7 font-extrabold">Dein Song</p>
                    <p aria-live="polite" className="relative text-[17px] leading-6 font-semibold">
                      {describePosition(others.map((card) => card.year), position)}
                    </p>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
        {!isClosed && arrowButton(1)}
      </div>

      <button
        type="button"
        disabled={busy || (!isClosed && (!canMove || isWaiting))}
        onClick={() => (isClosed ? onContinue() : onPlace(position))}
        className="h-[62px] w-[420px] max-w-full self-center rounded-knopf bg-gelb px-5 text-[25px] font-extrabold text-gelb-tinte active:translate-y-px disabled:bg-white/15 disabled:text-white"
      >
        <span className="block truncate">
          {isClosed ? (round.is_last ? 'Zum Ergebnis' : `Weiter: ${next.name} ist dran`) : isWaiting ? 'Moment …' : 'Hier ablegen'}
        </span>
      </button>
    </div>
  )
}
