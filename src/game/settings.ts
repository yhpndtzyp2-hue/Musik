import type { Category, Ending, RoomInfo, Settings } from './types'

/** Die bunte Mischung steht für sich. Alle anderen Richtungen lassen sich kombinieren. */
export const MIX = 'mix'

/** Tippen auf eine Richtung nimmt sie dazu oder weg. Bleibt keine übrig, gilt die Mischung. */
export function toggleCategory(chosen: string[], id: string): string[] {
  if (id === MIX) return [MIX]
  const rest = chosen.filter((each) => each !== MIX && each !== id)
  if (!chosen.includes(id)) return [...rest, id]
  return rest.length > 0 ? rest : [MIX]
}

/** Was von einer gemerkten Auswahl noch geht. */
export function validCategories(wanted: string[], categories: Category[]): string[] {
  const valid = categories.map(({ id }) => id).filter((id) => wanted.includes(id))
  return valid.length > 0 ? valid : [MIX]
}

export function chosenCategories(categories: Category[] | null): string[] {
  const ids = (categories ?? []).filter(({ chosen }) => chosen).map(({ id }) => id)
  return ids.length > 0 ? ids : [MIX]
}

export function musicText(categories: Category[] | null): string {
  const titles = (categories ?? []).filter(({ chosen }) => chosen).map(({ title }) => title)
  return titles.length > 0 ? `Musik: ${titles.join(', ')}.` : ''
}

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
