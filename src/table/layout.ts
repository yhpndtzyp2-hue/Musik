/** Rechnet aus, wo am Spieltisch welcher Platz liegt. Reine Mathematik, ohne Anzeige. */
export const MIN_SEATS = 2
export const MAX_SEATS = 8

/** Für diese Fläche ist der Tisch gezeichnet. Größere und kleinere Tablets werden skaliert. */
export const STAGE = { width: 1180, height: 820 } as const

const GAP = 12
/** Tiefe eines Platzes: schmal, solange jemand wartet, breit für die Person, die dran ist. */
const SLIM = 132
const WIDE = 362
/** Länge der Nachbarplätze an der Seite, an der gerade jemand dran ist. */
const NEIGHBOUR = 200

export type Side = 'bottom' | 'left' | 'top' | 'right'

/** Im Uhrzeigersinn, von oben auf den Tisch gesehen. */
const clockwise: Side[] = ['bottom', 'left', 'top', 'right']
const rotations: Record<Side, number> = { bottom: 0, left: 90, top: 180, right: -90 }

const plans: Record<number, Partial<Record<Side, number>>> = {
  2: { bottom: 1, top: 1 },
  3: { bottom: 1, left: 1, right: 1 },
  4: { bottom: 1, left: 1, top: 1, right: 1 },
  5: { bottom: 1, left: 1, top: 2, right: 1 },
  6: { bottom: 2, left: 1, top: 2, right: 1 },
  7: { bottom: 2, left: 1, top: 3, right: 1 },
  8: { bottom: 3, left: 1, top: 3, right: 1 },
}

export interface Place {
  side: Side
  /** Wievielter an dieser Seite, im Uhrzeigersinn. */
  index: number
  /** Wie viele an dieser Seite sitzen. */
  of: number
}

/** Plätze in Spielreihenfolge. */
export function places(count: number): Place[] {
  const plan = plans[count] ?? {}
  return clockwise.flatMap((side) => {
    const of = plan[side] ?? 0
    return Array.from({ length: of }, (_, index) => ({ side, index, of }))
  })
}

/** Ungedrehtes Rechteck um seine Mitte, danach um `rotation` Grad gedreht. */
export interface Box {
  x: number
  y: number
  length: number
  depth: number
  rotation: number
}

export interface TableLayout {
  seats: Box[]
  /** Freie Fläche in der Mitte. */
  center: { x: number; y: number; width: number; height: number }
}

export function tableLayout(count: number, active: number, width: number, height: number): TableLayout {
  const all = places(count)
  const activeSide = all[active]?.side
  const depth = (side: Side) => (!plans[count]?.[side] ? 0 : side === activeSide ? WIDE : SLIM)
  const inset = (side: Side) => (depth(side) ? depth(side) + GAP : 0)
  const isUpright = activeSide === 'bottom' || activeSide === 'top'

  /** Anfang und Ende einer Seite. Die Seite, an der jemand dran ist, bekommt die volle Länge. */
  const extent = (side: Side): [number, number] => {
    if (side === 'left' || side === 'right') {
      return isUpright
        ? [activeSide === 'top' ? WIDE : 0, height - (activeSide === 'bottom' ? WIDE : 0)]
        : [0, height]
    }
    return side === activeSide ? [0, width] : [inset('left'), width - inset('right')]
  }

  const seats = all.map(({ side, index, of }, seat): Box => {
    const [start, end] = extent(side)
    const total = end - start
    const lengths = Array.from({ length: of }, (_, other) => {
      if (side !== activeSide || of === 1) return (total - (of - 1) * GAP) / of
      return other === all[active]!.index ? total - (of - 1) * (NEIGHBOUR + GAP) : NEIGHBOUR
    })
    const before = lengths.slice(0, index).reduce((sum, length) => sum + length + GAP, 0)
    const along = before + lengths[index]! / 2
    const band = seat === active ? WIDE : SLIM
    // Unten und links läuft der Uhrzeigersinn gegen die Koordinaten.
    const position = side === 'bottom' || side === 'left' ? end - along : start + along
    return {
      x: side === 'left' ? band / 2 : side === 'right' ? width - band / 2 : position,
      y: side === 'top' ? band / 2 : side === 'bottom' ? height - band / 2 : position,
      length: lengths[index]!,
      depth: band,
      rotation: rotations[side],
    }
  })

  const [left, right, top, bottom] = [depth('left'), width - depth('right'), depth('top'), height - depth('bottom')]
  return { seats, center: { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top } }
}

/** Drehung im Uhrzeigersinn, mit der eine nach unten zeigende Spitze auf den Platz zeigt. */
export function pointerAngle(center: { x: number; y: number }, seat: Box): number {
  return (Math.atan2(center.x - seat.x, seat.y - center.y) * 180) / Math.PI
}

/** Dreht immer vorwärts weiter, damit die Spitze im Uhrzeigersinn zur nächsten Person wandert. */
export function turnForward(previous: number, next: number): number {
  const step = (((next - previous) % 360) + 360) % 360
  // Kleine Schritte zurück entstehen nur, wenn sich die Fläche ändert. Keine Ehrenrunde.
  return previous + (step > 300 ? step - 360 : step)
}

/** Rechnet eine Fingerbewegung auf dem Bildschirm in die Richtung des gedrehten Platzes um. */
export function alongSeat(dx: number, dy: number, rotation: number): number {
  const angle = (rotation * Math.PI) / 180
  return dx * Math.cos(angle) + dy * Math.sin(angle)
}

/** Breite einer Karte, damit alle in die Reihe passen. */
export function cardWidth(available: number, count: number, max: number, gap: number): number {
  if (count === 0) return max
  return Math.max(4, Math.min(max, (available - (count - 1) * gap) / count))
}
