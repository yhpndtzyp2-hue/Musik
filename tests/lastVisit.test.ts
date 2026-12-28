import { describe, expect, it } from 'vitest'
import { lastVisit } from '../src/access/lastVisit'

describe('lastVisit', () => {
  const now = new Date(2026, 11, 28, 0, 30)
  const at = (...parts: [number, number, number, number]) => lastVisit(new Date(...parts).toISOString(), now)

  it('zählt Kalendertage', () => {
    expect(at(2026, 11, 28, 0)).toBe('heute')
    // Erst eine Stunde her, aber vor Mitternacht
    expect(at(2026, 11, 27, 23)).toBe('gestern')
    expect(at(2026, 11, 26, 8)).toBe('vorgestern')
    expect(at(2026, 11, 18, 8)).toBe('vor 10 Tagen')
  })

  it('zeigt nichts aus der Zukunft, wenn die Uhr des Handys nachgeht', () => {
    expect(at(2026, 11, 29, 8)).toBe('heute')
  })
})
