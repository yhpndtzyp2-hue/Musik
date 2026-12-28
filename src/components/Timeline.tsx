import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'
import { describePosition, sleeveColor, type SongCard } from '../game/timeline'
import { scrollBehavior } from '../lib/motion'
import { Vinyl } from './Vinyl'

const ROW = 78
const GAP = 104
/** Freier Rand beim Mitscrollen: oben etwas Luft, unten Platz für die Knopfleiste. */
const EDGE_TOP = 90
const EDGE_BOTTOM = 130

interface Props {
  cards: readonly SongCard[]
  /** Lücke, in der die eigene Platte gerade steckt. Ohne Angabe zeigt die Kiste nur die Karten. */
  position?: number
  onMove?: ((position: number) => void) | undefined
}

/** Plattenkiste: alte Songs hinten, neue vorne, die eigene Platte dazwischen. */
export function Timeline({ cards, position, onMove }: Props) {
  const list = useRef<HTMLOListElement>(null)
  const lastPosition = useRef(position)
  const isPlacing = position !== undefined
  const years = cards.map((card) => card.year)

  // Hält die eigene Platte samt der nächsten Hülle sichtbar, sobald sie bewegt wird.
  useEffect(() => {
    if (position === undefined || position === lastPosition.current || !list.current) return
    lastPosition.current = position
    const top = list.current.getBoundingClientRect().top + position * ROW
    const tooHigh = top - EDGE_TOP
    const tooLow = top + GAP + ROW - (window.innerHeight - EDGE_BOTTOM)
    const distance = tooHigh < 0 ? tooHigh : Math.max(0, Math.min(tooLow, tooHigh))
    if (distance !== 0) window.scrollBy({ top: distance, behavior: scrollBehavior() })
  }, [position])

  /** Tipp auf die obere Hälfte einer Hülle: davor ablegen, untere Hälfte: dahinter. */
  const moveTo = (index: number) => (event: MouseEvent<HTMLLIElement>) => {
    if (!onMove) return
    const { top } = event.currentTarget.getBoundingClientRect()
    onMove(event.clientY - top < ROW / 2 ? index : index + 1)
  }

  /** Die eigene Platte lässt sich auch ziehen und rastet in der nächsten Lücke ein. */
  const drag = (event: PointerEvent<HTMLLIElement>) => {
    if (!onMove || !list.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const fromTop = event.clientY - list.current.getBoundingClientRect().top - GAP / 2
    const next = Math.min(cards.length, Math.max(0, Math.round(fromTop / ROW)))
    if (next !== position) onMove(next)
  }

  const slide = 'absolute inset-x-0 top-0 transition-transform duration-300 ease-out motion-reduce:transition-none'

  return (
    <ol
      ref={list}
      aria-label="Deine Zeitleiste"
      className="relative overflow-hidden pt-[5px]"
      style={{ height: cards.length * ROW + (isPlacing ? GAP : 0) + 5 }}
    >
      {cards.map((card, index) => {
        const { background, ink } = sleeveColor(card.year)
        const shift = index * ROW + (isPlacing && index >= position ? GAP : 0) + 5
        return (
          <li
            key={`${card.year}-${card.title}`}
            onClick={moveTo(index)}
            className={slide}
            style={{ transform: `translateY(${shift}px)`, zIndex: index * 2 + 1 }}
          >
            <div
              className="flex items-center gap-3.5 rounded-t-huelle px-4 shadow-huelle"
              style={{ background, color: ink, height: ROW + GAP }}
            >
              <span className="flex h-[74px] w-full items-center gap-3.5 self-start">
                <span className="schrift-breit w-[104px] flex-none text-4xl tabular-nums">{card.year}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[17px] leading-[21px] font-bold">{card.title}</span>
                  <span className="block truncate text-[15px] leading-5 font-medium">{card.artist}</span>
                </span>
              </span>
            </div>
          </li>
        )
      })}
      {isPlacing && (
        <li
          onPointerDown={(event) => onMove && event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={drag}
          className={`${slide} px-3 ${onMove ? 'cursor-grab touch-none select-none' : ''}`}
          style={{ transform: `translateY(${position * ROW + 5}px)`, zIndex: position * 2, height: GAP }}
        >
          <div className="relative h-full overflow-hidden rounded-t-huelle bg-papier text-papier-tinte shadow-huelle">
            <Vinyl label="#FFFFFF" className="absolute top-6 right-2 w-36" />
            <div className="relative px-4 pt-4">
              <p className="text-[22px] leading-7 font-extrabold">Dein Song</p>
              <p aria-live="polite" className="font-semibold">
                {describePosition(years, position)}
              </p>
            </div>
          </div>
        </li>
      )}
    </ol>
  )
}
