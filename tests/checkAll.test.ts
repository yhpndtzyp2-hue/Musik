import { describe, expect, it } from 'vitest'
import type { CheckItem } from '../src/songs/api'
import { checkAll, NO_START, type Outcome } from '../src/songs/checkAll'

const kennung = (index: number) => `video${String(index).padStart(6, '0')}`

/** Spielt eine Prüfung durch. `outcomes` sagt für jedes Video, was bei welchem Versuch passiert. */
async function run(outcomes: (Outcome | Outcome[])[], stopAfter = Infinity, wereBlocked = false) {
  const items: CheckItem[] = outcomes.map((_, index) => ({ id: `song-${index}`, url: `https://www.youtube.com/watch?v=${kennung(index)}` }))
  const reports: [string, Outcome][] = []
  const tries = new Map<string, number>()
  let steps = 0
  const ending = await checkAll({
    items,
    wereBlocked,
    check: async ({ id }) => {
      const nth = tries.get(id) ?? 0
      tries.set(id, nth + 1)
      const plan = outcomes[Number(id.slice(5))]!
      return Array.isArray(plan) ? plan[nth]! : plan
    },
    report: async (item, outcome) => void reports.push([item.id, outcome]),
    onStep: () => (steps += 1),
    isStopped: () => steps >= stopAfter,
  })
  return { ending, reports, steps, tries }
}

describe('Prüfung aller Videos', () => {
  it('meldet laufende und gesperrte Videos', async () => {
    const { ending, reports, steps } = await run([null, 150, null, 100, 101])
    expect(ending).toBe('fertig')
    expect(steps).toBe(5)
    expect(new Map(reports)).toEqual(new Map<string, Outcome>([['song-0', null], ['song-1', 150], ['song-2', null], ['song-3', 100], ['song-4', 101]]))
  })

  it('sortiert nichts aus, wenn YouTube gar nichts mehr abspielt', async () => {
    const { ending, reports } = await run([null, null, ...Array<Outcome>(20).fill(150)])
    expect(ending).toBe('youtube-streikt')
    expect(reports).toEqual([['song-0', null], ['song-1', null]])
  })

  it('hält ein paar gesperrte hintereinander aus', async () => {
    const { ending, reports } = await run([...Array<Outcome>(7).fill(150), null])
    expect(ending).toBe('fertig')
    expect(reports).toHaveLength(8)
  })

  it('gibt einem lahmen Video eine zweite Chance', async () => {
    const { reports, tries } = await run([[NO_START, null], null])
    expect(tries.get(kennung(0))).toBe(2)
    expect(reports[0]).toEqual(['song-0', null])
  })

  it('merkt, wenn Videos nicht von selbst starten', async () => {
    const { ending, reports, steps } = await run([null, ...Array<Outcome>(10).fill(NO_START)])
    expect(ending).toBe('startet-nicht')
    expect(steps).toBe(4)
    expect(reports).toEqual([['song-0', null]])
  })

  it('merkt sich beim zweiten Blick auf die gesperrten auch zehn Fehler am Stück', async () => {
    const { ending, reports } = await run([...Array<Outcome>(9).fill(150), NO_START, null], Infinity, true)
    expect(ending).toBe('fertig')
    expect(reports).toHaveLength(11)
    expect(reports.filter(([, outcome]) => outcome === 150)).toHaveLength(9)
    expect(reports.at(-1)).toEqual(['song-10', null])
  })

  it('vergisst beim zweiten Blick nichts, wenn man mittendrin anhält', async () => {
    const { ending, reports } = await run([150, 150, 150, 150], 2, true)
    expect(ending).toBe('angehalten')
    expect(reports).toHaveLength(2)
  })

  it('hört auf Wunsch auf und lässt Zweifelsfälle offen', async () => {
    const { ending, reports } = await run([null, 150, null, null], 2)
    expect(ending).toBe('angehalten')
    expect(reports).toEqual([['song-0', null]])
  })
})
