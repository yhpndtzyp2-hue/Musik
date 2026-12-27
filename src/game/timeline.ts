export interface SongCard {
  year: number
  title: string
  artist: string
}

export interface SleeveColor {
  background: string
  ink: string
}

/** Jedes Jahrzehnt hat eine eigene Hüllenfarbe. */
export function sleeveColor(year: number): SleeveColor {
  if (year < 1960) return { background: '#6B3FA0', ink: '#FFFFFF' }
  if (year < 1970) return { background: '#F7B7CE', ink: '#3D0A1E' }
  if (year < 1980) return { background: '#FFB81F', ink: '#2A1B00' }
  if (year < 1990) return { background: '#D2341F', ink: '#FFFFFF' }
  if (year < 2000) return { background: '#8FD6E8', ink: '#06303B' }
  if (year < 2010) return { background: '#0C7A57', ink: '#FFFFFF' }
  if (year < 2020) return { background: '#F4F1FF', ink: '#241A52' }
  return { background: '#FF8A3D', ink: '#2B1000' }
}

/**
 * Position 0 liegt vor der ersten Karte, Position n nach der letzten.
 * Bei gleichem Jahr zählen beide Seiten als richtig.
 * Hier nur für die Übung in der Anleitung. Im Spiel entscheidet der Server.
 */
export function isCorrectPosition(years: readonly number[], position: number, year: number): boolean {
  if (!Number.isInteger(position) || position < 0 || position > years.length) return false
  const before = years[position - 1]
  const after = years[position]
  return (before === undefined || before <= year) && (after === undefined || year <= after)
}

/** Beschreibt die Lücke in Worten, zum Beispiel „1991 bis 2003“. */
export function describePosition(years: readonly number[], position: number): string {
  const before = years[position - 1]
  const after = years[position]
  if (before === undefined && after === undefined) return 'erste Platte'
  if (before === undefined) return `vor ${after}`
  if (after === undefined) return `nach ${before}`
  return `${before} bis ${after}`
}
