const KEY = 'spielername'

/** Der Name bleibt auf diesem Handy gespeichert, damit man ihn nur einmal eintippt. */
export function loadName(): string {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(KEY, name)
  } catch {
    // Ohne Speicher muss man den Namen beim nächsten Mal neu eintippen.
  }
}
