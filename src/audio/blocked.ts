/**
 * Gesperrte Videos ersetzt die App von selbst. Klappt es mehrmals hintereinander nicht, liegt
 * es nicht mehr an den Songs. Dann soll ein Mensch entscheiden, statt dass die App einen Song
 * nach dem anderen aussortiert.
 */
const MOST = 3
let inARow = 0

/** Das Video gibt es nicht mehr, oder der Rechteinhaber erlaubt es hier nicht. */
export const isBlocked = (error: number | null): error is number => error === 100 || error === 101 || error === 150

export function mayReplace(): boolean {
  inARow += 1
  return inARow <= MOST
}

export function songPlays(): void {
  inARow = 0
}
