import { describe, expect, it } from 'vitest'
import { toGameError } from '../src/game/errors'
import { djHint } from '../src/game/settings'

describe('Hinweis zur Rundenzahl', () => {
  const hint = (rounds: number, players: number) =>
    djHint({ rounds, target: null, seconds: 45, categories: ['mix'], musicMode: 'wechsel', musicUser: null }, players)

  it('sagt, wie oft jeder auflegt', () => {
    expect(hint(12, 4)).toBe('Jeder legt 3-mal auf')
    expect(hint(4, 4)).toBe('Jeder legt einmal auf')
    expect(hint(12, 5)).toBe('Nicht alle legen gleich oft auf')
    expect(hint(12, 1)).toBe('Der DJ wechselt jede Runde')
  })
})

describe('Fehlermeldungen', () => {
  it('übersetzt Fehler vom Server, von der Anmeldung und vom Netz', () => {
    expect(toGameError({ message: 'name_taken', code: 'P0001' }).message).toMatch(/Namen gibt es/)
    expect(toGameError({ message: 'Too many', code: 'over_request_rate_limit' }).message).toMatch(/WLAN/)
    expect(toGameError(new TypeError('Load failed')).key).toBe('offline')
    expect(toGameError(new Error('irgendwas')).key).toBe('unknown')
    expect(toGameError(undefined).key).toBe('unknown')
  })
})
