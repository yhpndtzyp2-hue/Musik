import { PauseScreen } from '../components/Pause'
import { useWakeLock } from '../lib/useWakeLock'
import { useRoundClock } from '../game/useRoundClock'
import { DjRound } from './DjRound'
import { GameOver } from './GameOver'
import { GuessRound } from './GuessRound'
import type { RoomViewProps } from './Lobby'

/** Laufendes Spiel: Der DJ sieht den Player, alle anderen ihre Kiste, am Ende steht der Sieger. */
export function Game(props: RoomViewProps) {
  const { state, clockOffset, refresh } = props
  const { room, round, me } = state
  const secondsLeft = useRoundClock(state, clockOffset, refresh)
  useWakeLock()

  if (room.status === 'finished' || !round) return <GameOver {...props} />
  // Beim DJ bleibt das Video auch in der Pause frei sichtbar, so verlangt es YouTube.
  if (round.dj_id === me) return <DjRound key={round.number} {...props} round={round} secondsLeft={secondsLeft} />
  const isPaused = room.paused_at !== null
  return (
    <>
      <div inert={isPaused}>
        <GuessRound key={round.number} {...props} round={round} secondsLeft={secondsLeft} />
      </div>
      {isPaused && <PauseScreen state={state} refresh={refresh} secondsLeft={secondsLeft} />}
    </>
  )
}
