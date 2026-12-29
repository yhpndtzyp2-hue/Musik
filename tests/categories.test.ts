import { describe, expect, it } from 'vitest'
import { chosenCategories, musicText, toggleCategory, validCategories } from '../src/game/settings'
import type { Category } from '../src/game/types'

const category = (id: string, title: string, chosen = false): Category => ({ id, title, chosen, songs: 100, from: 1980, to: 2026 })
const all = [category('mix', 'Bunt gemischt'), category('deutschrap', 'Deutschrap', true), category('hiphop', 'Hip-Hop auf Englisch', true)]

describe('Musikrichtungen wählen', () => {
  it('löst die bunte Mischung ab und mischt mehrere Richtungen', () => {
    expect(toggleCategory(['mix'], 'deutschrap')).toEqual(['deutschrap'])
    expect(toggleCategory(['deutschrap'], 'hiphop')).toEqual(['deutschrap', 'hiphop'])
    expect(toggleCategory(['deutschrap', 'hiphop'], 'deutschrap')).toEqual(['hiphop'])
  })

  it('kehrt zur bunten Mischung zurück, auch wenn sonst nichts übrig bleibt', () => {
    expect(toggleCategory(['deutschrap', 'hiphop'], 'mix')).toEqual(['mix'])
    expect(toggleCategory(['deutschrap'], 'deutschrap')).toEqual(['mix'])
    expect(toggleCategory(['mix'], 'mix')).toEqual(['mix'])
  })

  it('nimmt aus der gemerkten Auswahl nur, was es noch gibt', () => {
    expect(validCategories(['hiphop', 'deutschrap'], all)).toEqual(['deutschrap', 'hiphop'])
    expect(validCategories(['polka', 'hiphop'], all)).toEqual(['hiphop'])
    expect(validCategories(['polka'], all)).toEqual(['mix'])
  })
})

describe('Gewählte Musik', () => {
  it('steht in der Lobby', () => {
    expect(chosenCategories(all)).toEqual(['deutschrap', 'hiphop'])
    expect(musicText(all)).toBe('Musik: Deutschrap, Hip-Hop auf Englisch.')
  })

  it('ist ohne Angabe die bunte Mischung', () => {
    expect(chosenCategories(null)).toEqual(['mix'])
    expect(musicText(null)).toBe('')
  })
})
