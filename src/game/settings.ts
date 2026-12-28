import type { Settings } from './types'

/** „Jeder legt 3-mal auf“, sofern die Rundenzahl für alle aufgeht. */
export function djHint({ musicMode, rounds }: Settings, playerCount: number): string {
  if (musicMode === 'fest') return 'Ein Handy spielt alle Songs'
  if (playerCount < 2) return 'Der DJ wechselt jede Runde'
  if (rounds % playerCount !== 0) return 'Nicht alle legen gleich oft auf'
  const times = rounds / playerCount
  return times === 1 ? 'Jeder legt einmal auf' : `Jeder legt ${times}-mal auf`
}
