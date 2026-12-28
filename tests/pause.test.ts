import { beforeEach, describe, expect, it } from 'vitest'
import { isBlocked, mayReplace, songPlays } from '../src/audio/blocked'
import { pauseText } from '../src/components/Pause'
import type { RoomState } from '../src/game/types'
import { secondsUntil } from '../src/game/useSecondsLeft'

describe('Uhr', () => {
  const end = '2026-12-28T12:00:45Z'
  const at = (time: string) => Date.parse(`2026-12-28T${time}Z`)

  it('zählt herunter und nie unter null', () => {
    expect(secondsUntil(end, at('12:00:00'), null)).toBe(45)
    expect(secondsUntil(end, at('12:00:44.200'), null)).toBe(1)
    expect(secondsUntil(end, at('12:05:00'), null)).toBe(0)
  })

  it('steht in der Pause', () => {
    const paused = '2026-12-28T12:00:15+00:00'
    expect(secondsUntil(end, at('12:00:15'), paused)).toBe(30)
    expect(secondsUntil(end, at('13:30:00'), paused)).toBe(30)
  })
})

describe('Text zur Pause', () => {
  const state = (by: string | null, kind = 'handys') =>
    ({ me: 'a', room: { kind, paused_by: by }, players: [{ id: 'a', name: 'Lea' }, { id: 'b', name: 'Can' }] }) as unknown as RoomState

  it('nennt, wer angehalten hat und wie viel Zeit bleibt', () => {
    expect(pauseText(state('b'), 23)).toBe('Can hat das Spiel angehalten. Die Zeit steht bei 23 Sekunden.')
    expect(pauseText(state('a'), 1)).toBe('Du hast das Spiel angehalten. Die Zeit steht bei 1 Sekunde.')
    expect(pauseText(state('weg'), null)).toBe('Das Spiel ist angehalten.')
    expect(pauseText(state('b', 'tisch'), null)).toBe('Das Spiel ist angehalten.')
  })
})

describe('Gesperrte Videos', () => {
  beforeEach(songPlays)

  it('erkennt nur eindeutige Sperren', () => {
    expect([100, 101, 150].every(isBlocked)).toBe(true)
    expect([0, 2, 5, 153, null].some(isBlocked)).toBe(false)
  })

  it('ersetzt höchstens drei hintereinander von selbst', () => {
    expect([mayReplace(), mayReplace(), mayReplace(), mayReplace()]).toEqual([true, true, true, false])
    songPlays()
    expect(mayReplace()).toBe(true)
  })
})
