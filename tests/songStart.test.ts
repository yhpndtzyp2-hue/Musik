import { describe, expect, it } from 'vitest'
import { songStart } from '../src/audio/songStart'
import { BUFFERING, PAUSED, PLAYING } from '../src/audio/youtube'

const TICK = 200

/** Ein Player, wie er sich auf dem Handy verhält. `stuck` bestimmt, an welchen Stellen er hängen bleibt. */
class Phone {
  state = PLAYING
  time = 0
  now = 0
  seeks: number[] = []
  /** So lange meldet er nach einem Sprung noch die alte Stelle. */
  lag = 0
  private target: number | undefined
  private wait = 0
  private readonly step: ReturnType<typeof songStart>
  private readonly stuck: (place: number) => boolean

  constructor(wanted: number, stuck: (place: number) => boolean = () => false) {
    this.step = songStart(wanted)
    this.stuck = stuck
  }

  seek(place: number) {
    this.target = place
    this.wait = this.lag
  }

  /** Lässt die Zeit laufen und sagt, nach wie vielen Millisekunden der Song als gestartet gilt. */
  play(ms: number): number | null {
    for (const end = this.now + ms; this.now < end; ) {
      this.now += TICK
      if (this.target !== undefined && this.wait <= 0) {
        this.time = this.target
        this.state = this.stuck(this.target) ? BUFFERING : PLAYING
        this.target = undefined
      } else if (this.state === PLAYING) this.time += TICK / 1000
      this.wait -= TICK
      const next = this.step(this.state, this.time, this.now)
      if (next === 'plays') return this.now
      if (next) {
        this.seeks.push(next.seek)
        this.seek(next.seek)
      }
    }
    return null
  }
}

describe('Start eines Songs', () => {
  it('gilt ohne Startzeit als gestartet, sobald er läuft', () => {
    const phone = new Phone(0)
    expect(phone.play(5000)).toBeLessThanOrEqual(800)
    expect(phone.seeks).toEqual([])
  })

  it('läuft vorne an und springt dann zum Gesang', () => {
    const phone = new Phone(35)
    expect(phone.play(5000)).toBeLessThanOrEqual(1200)
    expect(phone.seeks).toEqual([35])
    expect(phone.time).toBeGreaterThanOrEqual(35)
  })

  it('zählt die alte Stelle nicht, die der Player nach dem Sprung noch kurz meldet', () => {
    const phone = new Phone(35)
    phone.lag = 1000
    phone.play(10_000)
    expect(phone.seeks).toEqual([35])
    expect(phone.time).toBeGreaterThanOrEqual(35)
  })

  it('versucht es weiter vorne, wenn der Sprung hängen bleibt', () => {
    const phone = new Phone(35, (place) => place === 35)
    expect(phone.play(20_000)).toBeLessThanOrEqual(4500)
    expect(phone.seeks).toEqual([35, 31])

    const worse = new Phone(35, (place) => place > 25)
    expect(worse.play(20_000)).toBeLessThanOrEqual(8000)
    expect(worse.seeks).toEqual([35, 31, 25])
  })

  it('springt nicht vor den Anfang', () => {
    const phone = new Phone(6, () => true)
    phone.play(30_000)
    expect(phone.seeks).toEqual([6, 2, 0])
  })

  it('merkt sofort, wenn jemand von Hand zurückspult', () => {
    const phone = new Phone(35, (place) => place === 35)
    expect(phone.play(2000)).toBeNull()
    phone.seek(25)
    expect(phone.play(5000)).toBeLessThanOrEqual(2000 + 800)
    expect(phone.seeks).toEqual([35])
  })

  it('gibt das Springen auf, wenn nichts hilft, und nimmt den Song da, wo er dann läuft', () => {
    const phone = new Phone(35, (place) => place >= 20)
    expect(phone.play(20_000)).toBeNull()
    expect(phone.seeks).toEqual([35, 31, 25])
    phone.seek(3)
    expect(phone.play(2000)).not.toBeNull()
    expect(phone.seeks).toHaveLength(3)
  })

  it('wartet, solange der Song noch nicht läuft oder angehalten ist', () => {
    const step = songStart(35)
    for (let now = 0; now < 20_000; now += TICK) expect(step(PLAYING, 0, now)).toBeNull()

    const phone = new Phone(35, (place) => place === 35)
    expect(phone.play(1000)).toBeNull()
    phone.state = PAUSED
    expect(phone.play(60_000)).toBeNull()
    expect(phone.seeks).toEqual([35])
  })
})
