import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { parseVideo, PLAYER_HOST } from '../audio/youtube'
import { toGameError } from '../game/errors'
import { songApi, type SongCheckState } from './api'
import { checkAll, type Ending } from './checkAll'
import { openCheckPlayer } from './checkPlayer'

const PLAIN_HOST = 'https://www.youtube.com'

export interface Progress {
  done: number
  blocked: number
  /** Geschätzte Restdauer in Minuten, sobald genug Videos gelaufen sind. */
  minutesLeft: number | null
  /** Zweiter Durchgang nur mit den gesperrten Videos. */
  second: boolean
}

/** Führt die Prüfung aller Videos im sichtbaren Player durch und meldet jedes Ergebnis dem Server. */
export function useSongCheck(frame: RefObject<HTMLDivElement | null>) {
  const [state, setState] = useState<SongCheckState>()
  const [progress, setProgress] = useState<Progress>()
  const [ending, setEnding] = useState<Ending>()
  const [error, setError] = useState<string>()
  const stopped = useRef(true)

  const load = useCallback(async () => {
    try {
      const next = await songApi.state()
      setState(next)
      setError(undefined)
      return next
    } catch (reason) {
      setError(toGameError(reason).message)
      return null
    }
  }, [])
  useEffect(() => void load(), [load])

  const stop = useCallback(() => {
    stopped.current = true
  }, [])

  // Im Hintergrund spielt kein Video, dann sähe alles gesperrt aus.
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && stop()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      stop()
    }
  }, [stop])

  const start = useCallback(async (wereBlocked = false) => {
    const now = await load()
    if (!now || !frame.current) return
    stopped.current = false
    setEnding(undefined)
    const isStopped = () => stopped.current

    let done = now.total - now.open.length
    let blocked = now.blocked
    const begun = performance.now()
    let steps = 0
    setProgress({ done, blocked, minutesLeft: null, second: false })

    /** Öffnet einen Player, lässt ihn arbeiten und räumt ihn weg. */
    const withPlayer = async <T>(host: string, items: SongCheckState['open'], work: (check: Awaited<ReturnType<typeof openCheckPlayer>>['check']) => Promise<T>) => {
      const player = await openCheckPlayer(frame.current!, host, parseVideo(items[0]!.url)!)
      try {
        return await work(player.check)
      } finally {
        player.close()
      }
    }

    try {
      let result: Ending = 'fertig'
      if (now.open.length > 0) {
        result = await withPlayer(PLAYER_HOST, now.open, (check) =>
          checkAll({
            items: now.open,
            check,
            report: (item, outcome) => songApi.report(item, outcome),
            wereBlocked,
            isStopped,
            onStep: (outcome) => {
              done += 1
              steps += 1
              if (outcome !== null) blocked += 1
              const left = ((performance.now() - begun) / steps) * (now.total - done)
              setProgress({ done, blocked, minutesLeft: steps < 5 ? null : Math.ceil(left / 60_000), second: false })
            },
          }),
        )
      }

      // Zweiter Versuch für die gesperrten: Liegt es an der datensparsamen Adresse?
      const { retry } = result === 'fertig' ? ((await load()) ?? { retry: [] }) : { retry: [] }
      if (retry.length > 0) {
        await withPlayer(PLAIN_HOST, retry, async (check) => {
          for (const item of retry) {
            if (isStopped()) return
            setProgress({ done, blocked, minutesLeft: null, second: true })
            const outcome = await check(parseVideo(item.url)!)
            if (!isStopped()) await songApi.report(item, item.error, outcome === null)
          }
        })
        if (isStopped()) result = 'angehalten'
      }
      setEnding(result)
    } catch (reason) {
      setError(toGameError(reason).message)
    } finally {
      stopped.current = true
      setProgress(undefined)
      await load()
    }
  }, [frame, load])

  const recheck = useCallback(
    async (onlyBlocked: boolean) => {
      try {
        await songApi.recheck(onlyBlocked)
        await start(onlyBlocked)
      } catch (reason) {
        setError(toGameError(reason).message)
      }
    },
    [start],
  )

  return { state, progress, ending, error, start, stop, recheck }
}
