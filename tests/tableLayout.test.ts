import { describe, expect, it } from 'vitest'
import { alongSeat, cardWidth, MAX_SEATS, MIN_SEATS, places, pointerAngle, STAGE, tableLayout, turnForward, type Box } from '../src/table/layout'

const { width, height } = STAGE
const counts = Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, index) => MIN_SEATS + index)

/** Fläche nach dem Drehen: links, rechts, oben, unten. */
function edges({ x, y, length, depth, rotation }: Box) {
  const [w, h] = rotation % 180 === 0 ? [length, depth] : [depth, length]
  return { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 }
}
const overlaps = (a: Box, b: Box) => {
  const [p, q] = [edges(a), edges(b)]
  return p.left < q.right - 0.01 && q.left < p.right - 0.01 && p.top < q.bottom - 0.01 && q.top < p.bottom - 0.01
}

describe('Spieltisch', () => {
  it('hat für 2 bis 8 Personen je einen Platz', () => {
    for (const count of counts) expect(places(count)).toHaveLength(count)
    expect(places(4).map((place) => place.side)).toEqual(['bottom', 'left', 'top', 'right'])
  })

  it.each(counts)('legt %i Plätze ohne Überlappung auf die Fläche, egal wer dran ist', (count) => {
    for (const [w, h] of [[width, height], [width, 900], [1400, height]] as const) {
      for (let active = 0; active < count; active++) {
        const { seats, center } = tableLayout(count, active, w, h)
        for (const [index, seat] of seats.entries()) {
          const { left, right, top, bottom } = edges(seat)
          expect(Math.min(left, top)).toBeGreaterThanOrEqual(-0.01)
          expect(right).toBeLessThanOrEqual(w + 0.01)
          expect(bottom).toBeLessThanOrEqual(h + 0.01)
          for (const other of seats.slice(index + 1)) expect(overlaps(seat, other)).toBe(false)
        }
        expect(seats[active]!.length).toBeGreaterThan(740)
        expect(Math.min(center.width, center.height)).toBeGreaterThan(300)
      }
    }
  })

  it.each(counts)('sitzt bei %i Personen im Uhrzeigersinn', (count) => {
    const { seats } = tableLayout(count, 0, width, height)
    const middle = { x: width / 2, y: height / 2 }
    const angles = seats.map((seat) => pointerAngle(middle, seat))
    let turned = 0
    for (let index = 0; index < count; index++) {
      const step = turnForward(angles[index]!, angles[(index + 1) % count]!) - angles[index]!
      expect(step).toBeGreaterThan(0)
      turned += step
    }
    expect(turned).toBeCloseTo(360)
  })

  it('zeigt auf die Person, die dran ist', () => {
    const angles = [0, 1, 2, 3].map((active) => {
      const { seats, center } = tableLayout(4, active, width, height)
      return Math.round(pointerAngle(center, seats[active]!) + 360) % 360
    })
    expect(angles).toEqual([0, 90, 180, 270])
    expect(turnForward(270, 0)).toBe(360)
    expect(turnForward(360, 90)).toBe(450)
  })

  it('rechnet Fingerbewegungen auf den gedrehten Platz um', () => {
    expect(alongSeat(10, 0, 0)).toBeCloseTo(10)
    expect(alongSeat(0, 10, 90)).toBeCloseTo(10)
    expect(alongSeat(-10, 0, 180)).toBeCloseTo(10)
    expect(alongSeat(0, -10, -90)).toBeCloseTo(10)
  })

  it('macht Karten schmaler, wenn es eng wird', () => {
    expect(cardWidth(900, 3, 146, 6)).toBe(146)
    expect(cardWidth(600, 10, 146, 6)).toBeCloseTo(54.6)
    expect(cardWidth(600, 0, 146, 6)).toBe(146)
  })
})
