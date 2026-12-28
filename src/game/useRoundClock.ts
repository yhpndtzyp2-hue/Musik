import { useEffect, useState } from 'react'
import { api } from './api'
import type { RoomState } from './types'
import { useSecondsLeft } from './useSecondsLeft'

/**
 * Restzeit der Runde. Ist sie um, stößt jedes Gerät die Auswertung an. Der Server wertet
 * nur einmal aus und lässt Antworten noch 2 Sekunden nach, falls das Netz langsam ist.
 */
export function useRoundClock({ room, round }: RoomState, clockOffset: number, refresh: () => Promise<boolean>): number | null {
  const secondsLeft = useSecondsLeft(round?.status === 'guessing' ? round.ends_at : null, clockOffset, room.paused_at)
  const isOver = secondsLeft === 0 && !room.paused_at
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!isOver) return
    const timer = setTimeout(async () => {
      await api.closeRound(room.id).catch(() => undefined)
      await refresh()
      setAttempt((count) => count + 1)
    }, 2100 + Math.random() * 400)
    return () => clearTimeout(timer)
  }, [isOver, attempt, room.id, refresh])

  return secondsLeft
}
