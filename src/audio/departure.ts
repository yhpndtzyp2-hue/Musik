import { serviceNames, type Service } from './songLinks'

/** Merkt sich, wann und von welchem Seitenaufruf aus die Streaming-App geöffnet wurde. */
export interface Departure {
  service: Service
  leftAt: number
  pageId: string
}

export interface ReturnReport {
  service: string
  seconds: number
  reloaded: boolean
}

const KEY = 'link-test-departure'

/** Andere pageId heißt: iOS hat die Seite zwischendurch beendet und neu geladen. */
export function describeReturn(departure: Departure, now: number, pageId: string): ReturnReport {
  return {
    service: serviceNames[departure.service],
    seconds: Math.max(0, Math.round((now - departure.leftAt) / 1000)),
    reloaded: departure.pageId !== pageId,
  }
}

export function parseDeparture(raw: string | null): Departure | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<Departure> | null
    if (
      value &&
      (value.service === 'spotify' || value.service === 'apple') &&
      typeof value.leftAt === 'number' &&
      typeof value.pageId === 'string'
    ) {
      return { service: value.service, leftAt: value.leftAt, pageId: value.pageId }
    }
  } catch {
    // Unlesbarer Eintrag zählt wie kein Eintrag.
  }
  return null
}

export function saveDeparture(departure: Departure): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(departure))
  } catch {
    // Ohne Speicher fehlt nur die Auswertung, der Link funktioniert trotzdem.
  }
}

/** Liest den Eintrag einmal aus und löscht ihn. */
export function takeDeparture(): Departure | null {
  try {
    const departure = parseDeparture(localStorage.getItem(KEY))
    localStorage.removeItem(KEY)
    return departure
  } catch {
    return null
  }
}
