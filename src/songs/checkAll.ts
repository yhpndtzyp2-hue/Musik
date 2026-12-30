import { parseVideo, type Video } from '../audio/youtube'
import type { CheckItem } from './api'

/** Ergebnis eines Versuchs: null heißt „läuft“, sonst die Fehlernummer des Players. */
export type Outcome = number | null
/** Eigene Nummer für ein Video, das ohne Fehlermeldung einfach nicht losgeht. */
export const NO_START = 0

/** So viele Fehler am Stück liegen nicht mehr an den Videos. */
const SUSPICIOUS = 8
const STUCK = 3

export type Ending = 'fertig' | 'angehalten' | 'startet-nicht' | 'youtube-streikt'

interface Job {
  items: readonly CheckItem[]
  check: (video: Video) => Promise<Outcome>
  report: (item: CheckItem, outcome: Outcome) => Promise<void>
  /** Alle waren schon gesperrt. Dann sind viele Fehler am Stück normal und keine Störung. */
  wereBlocked?: boolean
  /** Nach jedem Video, für die Anzeige. */
  onStep: (outcome: Outcome) => void
  isStopped: () => boolean
}

/**
 * Prüft Videos der Reihe nach. Ein Fehler wird erst gemeldet, wenn danach wieder ein Video
 * läuft. Sonst würde eine Störung bei YouTube reihenweise gute Songs aussortieren.
 */
export async function checkAll({ items, check, report, wereBlocked = false, onStep, isStopped }: Job): Promise<Ending> {
  let doubtful: { item: CheckItem; outcome: number }[] = []
  const settle = async () => {
    for (const { item, outcome } of doubtful) await report(item, outcome)
    doubtful = []
  }

  for (const item of items) {
    if (isStopped()) return 'angehalten'
    const video = parseVideo(item.url)
    let outcome = video ? await check(video) : NO_START
    // Ein lahmes Netz bekommt eine zweite Chance.
    if (video && outcome === NO_START && !isStopped()) outcome = await check(video)
    if (isStopped()) return 'angehalten'
    onStep(outcome)

    if (outcome === null || wereBlocked) {
      await settle()
      await report(item, outcome)
      continue
    }
    doubtful.push({ item, outcome })
    if (doubtful.length >= STUCK && doubtful.slice(-STUCK).every((entry) => entry.outcome === NO_START)) return 'startet-nicht'
    if (doubtful.length >= SUSPICIOUS) return 'youtube-streikt'
  }
  await settle()
  return 'fertig'
}
