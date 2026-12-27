import { describe, expect, it } from 'vitest'
import { describePosition, isCorrectPosition, sleeveColor } from '../src/game/timeline'

const years = [1967, 1983, 1983, 2013]

describe('Song einsortieren', () => {
  it('nimmt genau die passende Lücke an', () => {
    const correct = [0, 1, 2, 3, 4].filter((position) => isCorrectPosition(years, position, 1997))
    expect(correct).toEqual([3])
  })

  it('zählt bei gleichem Jahr beide Seiten', () => {
    const correct = [0, 1, 2, 3, 4].filter((position) => isCorrectPosition(years, position, 1983))
    expect(correct).toEqual([1, 2, 3])
  })

  it('nimmt Songs vor der ersten und nach der letzten Karte an', () => {
    expect(isCorrectPosition(years, 0, 1955)).toBe(true)
    expect(isCorrectPosition(years, 4, 2024)).toBe(true)
    expect(isCorrectPosition([], 0, 2000)).toBe(true)
  })

  it('lehnt unmögliche Positionen ab', () => {
    for (const position of [-1, 5, 1.5, Number.NaN]) {
      expect(isCorrectPosition(years, position, 1997)).toBe(false)
    }
  })

  it('beschreibt die Lücke in Worten', () => {
    expect(describePosition(years, 0)).toBe('vor 1967')
    expect(describePosition(years, 3)).toBe('1983 bis 2013')
    expect(describePosition(years, 4)).toBe('nach 2013')
    expect(describePosition([], 0)).toBe('erste Platte')
  })
})

/** Kontrast nach WCAG, damit jede Hülle lesbar bleibt. */
function contrast(a: string, b: string): number {
  const light = [a, b].map((hex) => {
    const [r = 0, g = 0, blue = 0] = [1, 3, 5].map((start) => {
      const value = parseInt(hex.slice(start, start + 2), 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue + 0.05
  })
  return Math.max(...light) / Math.min(...light)
}

describe('Hüllenfarben', () => {
  it('gibt jedem Jahrzehnt eine eigene, lesbare Farbe', () => {
    const colors = [1955, 1960, 1979, 1980, 1999, 2000, 2010, 2026].map(sleeveColor)
    expect(new Set(colors.map((color) => color.background)).size).toBe(8)
    for (const { background, ink } of colors) expect(contrast(background, ink)).toBeGreaterThanOrEqual(4.5)
  })
})
