import { PAUSED, PLAYING } from './youtube'

/** So lange darf es nach einem Sprung still bleiben, bevor die App es ein Stück früher versucht. */
const PATIENCE = 3000
/** So viele Sekunden vor der gewünschten Stelle liegt der erste, zweite und dritte Versuch. */
const EARLIER = [0, 4, 10]
/** So lange muss die Musik wirklich laufen, bis sie als gestartet gilt. */
const PROOF = 300
/** Näher dran lohnt sich kein Sprung, so genau trifft YouTube die Stelle auch nicht. */
const CLOSE = 2

/** Was als Nächstes zu tun ist: an eine Stelle springen, oder die Musik läuft. */
export type Step = { seek: number } | 'plays' | null

/**
 * Bringt einen Song zu der Stelle, an der er beginnen soll. Sagt man dem Player das gleich beim
 * Laden, bleibt er auf dem iPhone hängen. Deshalb läuft der Song vorne an und springt dann.
 * Bleibt er auch dabei hängen, versucht es die App etwas weiter vorne.
 *
 * Als gestartet gilt ein Song, sobald er wirklich weiterläuft, egal an welcher Stelle. Spult
 * jemand von Hand, zählt das also genauso.
 *
 * Die Funktion bekommt mehrmals pro Sekunde den Zustand des Players, die Stelle im Song in
 * Sekunden und die Uhrzeit in Millisekunden.
 */
export function songStart(wanted: number): (state: number, time: number, now: number) => Step {
  let last: { time: number; now: number } | undefined
  let jump: { from: number; to: number; age: number } | undefined
  let tries = 0
  let still = 0
  let runs = 0

  const seek = (from: number): Step => {
    const to = Math.max(0, wanted - EARLIER[tries]!)
    tries += 1
    jump = { from, to, age: 0 }
    still = 0
    runs = 0
    return { seek: to }
  }

  return (state, time, now) => {
    const before = last
    last = { time, now }
    // Angehalten: Diese Zeit zählt nicht mit.
    if (!before || state === PAUSED) return null
    const passed = Math.min(now - before.now, 500)
    const moves = state === PLAYING && time > before.time && time - before.time < CLOSE

    if (tries === 0 && wanted - time >= CLOSE) return moves ? seek(time) : null

    if (jump) jump.age += passed
    // Kurz nach dem Sprung meldet der Player noch die alte Stelle.
    const isOldPlace = jump !== undefined && time < jump.to - CLOSE && time >= jump.from && time <= jump.from + CLOSE + jump.age / 1000
    if (moves && !isOldPlace) {
      still = 0
      runs += passed
      return runs >= PROOF ? 'plays' : null
    }
    still += passed
    if (jump && still >= PATIENCE) {
      if (tries < EARLIER.length) return seek(time)
      // Mehr Versuche helfen nicht. Dann zählt der Song da, wo er läuft.
      jump = undefined
    }
    return null
  }
}
