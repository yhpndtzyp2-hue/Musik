import { useEffect, useState } from 'react'
import { useWakeLock } from '../lib/useWakeLock'
import { api } from '../game/api'
import { useSecondsLeft } from '../game/useSecondsLeft'
import { DjRound } from './DjRound'
import { GameOver } from './GameOver'
import { GuessRound } from './GuessRound'
import type { RoomViewProps } from './Lobby'

/** Laufendes Spiel: Der DJ sieht den Player, alle anderen ihre Kiste, am Ende steht der Sieger. */
export function Game(props: RoomViewProps) {
  const { state, clockOffset, refresh } = props
  const { room, round, me } = state
  const secondsLeft = useSecondsLeft(round?.status === 'guessing' ? round.ends_at : null, clockOffset)
  useWakeLock()

  // Ist die Zeit um, stößt jedes Handy die Auswertung an. Der Server wertet nur einmal aus
  // und lässt Antworten noch 2 Sekunden nach, falls das Netz langsam ist.
  const isOver = secondsLeft === 0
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

  if (room.status === 'finished' || !round) return <GameOver {...props} />
  return round.dj_id === me ? (
    <DjRound key={round.number} {...props} round={round} secondsLeft={secondsLeft} />
  ) : (
    <GuessRound key={round.number} {...props} round={round} secondsLeft={secondsLeft} />
  )
}
