import { describe, expect, it } from 'vitest'
import { cleanName, isCompleteCode, normalizeCode } from '../src/game/entry'

describe('Raumcode', () => {
  it('räumt Eingaben auf', () => {
    expect(normalizeCode(' ab-cd ')).toBe('ABCD')
    expect(normalizeCode('abcdef')).toBe('ABCD')
    expect(normalizeCode('i1o0xy')).toBe('XY')
  })

  it('erkennt vollständige Codes', () => {
    expect(isCompleteCode('ABCD')).toBe(true)
    expect(isCompleteCode('ABC')).toBe(false)
    expect(isCompleteCode('ABCO')).toBe(false)
  })
})

describe('Spielername', () => {
  it('entfernt überflüssige Leerzeichen und kürzt', () => {
    expect(cleanName('  Lea   M. ')).toBe('Lea M.')
    expect(cleanName('   ')).toBe('')
    expect(cleanName('Maximiliane-Alexandra')).toBe('Maximiliane-Alex')
  })
})
