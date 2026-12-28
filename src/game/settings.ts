import type { Ending, RoomInfo, Settings } from './types'

/** „Jeder legt 3-mal auf“, sofern die Rundenzahl für alle aufgeht. */
export function djHint({ musicMode, rounds, target }: Settings, playerCount: number): string {
  if (musicMode === 'fest') return 'Ein Handy spielt alle Songs'
  if (playerCount < 2 || target !== null) return 'Der DJ wechselt jede Runde'
  if (rounds % playerCount !== 0) return 'Nicht alle legen gleich oft auf'
  const times = rounds / playerCount
  return times === 1 ? 'Jeder legt einmal auf' : `Jeder legt ${times}-mal auf`
}

export function endingText({ rounds, target }: Ending): string {
  if (target !== null) return `Wer zuerst ${target} Karten hat, gewinnt.`
  return `Nach ${rounds} ${rounds === 1 ? 'Runde' : 'Runden'} gewinnt, wer die meisten Karten hat.`
}

export function roundLabel(room: Pick<RoomInfo, 'rounds_total' | 'target_cards'>, round: number): string {
  return room.target_cards === null ? `Runde ${round} von ${room.rounds_total}` : `Runde ${round}, Ziel: ${room.target_cards} Karten`
}
