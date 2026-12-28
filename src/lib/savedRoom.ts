const KEY = 'raum'

export interface SavedRoom {
  id: string
  code: string
}

/** Der Raum, in dem dieses Handy zuletzt war. Damit klappt die Rückkehr nach einem Abbruch. */
export function loadRoom(): SavedRoom | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SavedRoom> | null
    return value && typeof value.id === 'string' && typeof value.code === 'string'
      ? { id: value.id, code: value.code }
      : null
  } catch {
    return null
  }
}

export function saveRoom(room: SavedRoom): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(room))
  } catch {
    // Ohne Speicher kann man nach dem Schließen nur über den Code zurückkehren.
  }
}

export function forgetRoom(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nichts zu tun.
  }
}
