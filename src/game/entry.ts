export const NAME_MAX = 16
export const CODE_LENGTH = 4

/** Ohne I und O, weil man sie leicht mit 1 und 0 verwechselt. */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

/** Macht aus einer Eingabe wie „ab-cd “ den Raumcode „ABCD“. */
export function normalizeCode(input: string): string {
  return [...input.toUpperCase()]
    .filter((letter) => CODE_LETTERS.includes(letter))
    .slice(0, CODE_LENGTH)
    .join('')
}

/** QR-Codes führen auf Links mit ?code=ABCD, dann ist der Code schon ausgefüllt. */
export function codeFromLink(): string {
  return normalizeCode(new URLSearchParams(window.location.search).get('code') ?? '')
}

export function isCompleteCode(code: string): boolean {
  return code.length === CODE_LENGTH && normalizeCode(code) === code
}

export function cleanName(input: string): string {
  return [...input.trim().replace(/\s+/g, ' ')].slice(0, NAME_MAX).join('').trim()
}
