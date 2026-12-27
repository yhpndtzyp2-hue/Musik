import { describe, expect, it } from 'vitest'
import { describeReturn, parseDeparture } from '../src/audio/departure'

const departure = { service: 'spotify', leftAt: 1_000, pageId: 'a' } as const

describe('Rückkehr aus der Streaming-App', () => {
  it('meldet die Dauer und dass die Seite offen blieb', () => {
    expect(describeReturn(departure, 13_400, 'a')).toEqual({
      service: 'Spotify',
      seconds: 12,
      reloaded: false,
    })
  })

  it('erkennt, dass die Seite neu geladen wurde', () => {
    expect(describeReturn(departure, 13_400, 'b').reloaded).toBe(true)
  })

  it('zeigt nie eine negative Dauer', () => {
    expect(describeReturn(departure, 0, 'a').seconds).toBe(0)
  })

  it('verwirft fehlende und kaputte Einträge', () => {
    for (const raw of [null, '', 'kaputt', 'null', '{}', '{"service":"deezer","leftAt":1,"pageId":"a"}']) {
      expect(parseDeparture(raw)).toBeNull()
    }
    expect(parseDeparture(JSON.stringify(departure))).toEqual(departure)
  })
})
