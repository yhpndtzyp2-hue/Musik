import { MIX } from '../game/settings'
import type { TableRules } from '../game/types'

const KEY = 'spieltisch'

export interface TableSettings extends TableRules {
  count: number
  names: string[]
}

const start: TableSettings = { count: 4, names: Array.from({ length: 8 }, () => ''), rounds: 10, target: null, seconds: 45, categories: [MIX] }

/** Namen und Regeln vom letzten Mal, damit man sie nicht jedes Mal neu tippt. */
export function loadTable(): TableSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as TableSettings | null
    return saved && Array.isArray(saved.names) && saved.names.length === 8 ? { ...start, ...saved } : start
  } catch {
    return start
  }
}

export function saveTable(settings: TableSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // Ohne Speicher tippt man die Namen beim nächsten Mal neu.
  }
}
