import { useState } from 'react'
import { ArrowButton, Button } from '../components/Button'
import { LeaveButton, QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { PauseButton } from '../components/Pause'
import { RevealedSong } from '../components/RevealedSong'
import { Screen } from '../components/Screen'
import { Standings } from '../components/Standings'
import { Timeline } from '../components/Timeline'
import { api } from '../game/api'
import { roundLabel } from '../game/settings'
import type { RoomState, RoundInfo } from '../game/types'
import { useAction } from '../game/useAction'
import type { RoomViewProps } from './Lobby'

type Props = RoomViewProps & { round: RoundInfo; secondsLeft: number | null }

export function Countdown({ seconds }: { seconds: number | null }) {
  if (seconds === null) return null
  return (
    <p role="timer" aria-label={`Noch ${seconds} Sekunden`} className={`text-[52px] leading-none font-black tabular-nums [font-stretch:75%] ${seconds <= 10 ? 'text-gelb' : ''}`}>
      {seconds}
    </p>
  )
}

interface NextProps {
  state: RoomState
  round: RoundInfo
  busy: boolean
  run: (action: () => Promise<unknown>) => Promise<void>
}

/** Weiter geht es mit dem Host oder dem DJ, alle anderen warten. */
export function NextRoundButton({ state, round, busy, run }: NextProps) {
  const { room, players, me } = state
  if (me === room.host_id || me === round.dj_id) {
    return (
      <Button disabled={busy} onClick={() => void run(() => api.nextRound(room.id, round.number))}>
        {round.is_last ? 'Zum Ergebnis' : 'Nächste Runde'}
      </Button>
    )
  }
  const names = [round.dj_id, room.host_id]
    .filter((id, index, all) => all.indexOf(id) === index)
    .map((id) => players.find((player) => player.id === id)?.name)
    .filter(Boolean)
  return (
    <p role="status" className="flex min-h-16 flex-1 items-center justify-center text-center text-lg font-bold">
      {names.join(' oder ')} macht weiter
    </p>
  )
}

/** Ansicht für alle, die raten. */
export function GuessRound({ state, offline, refresh, onLeave, round, secondsLeft }: Props) {
  const { room, players, timeline, me } = state
  const { busy, error, run } = useAction(refresh)
  const [position, setPosition] = useState(() => Math.ceil(timeline.length / 2))

  const dj = players.find((player) => player.id === round.dj_id)?.name ?? 'Der DJ'
  const isHost = me === room.host_id
  const isActive = players.find((player) => player.id === me)?.active ?? false
  const locked = round.my_position
  const isClosed = round.status === 'closed'
  const canMove = isActive && locked === null && !isClosed && secondsLeft !== 0

  const guessers = players.filter((player) => player.id !== round.dj_id && player.active)
  const waitingFor = guessers.filter((player) => !player.answered).length
  const result = round.results?.[me]

  const title = isClosed
    ? result ? 'Passt genau rein' : result === false ? 'Knapp daneben' : 'Aufgelöst'
    : !isActive ? 'Gleich bist du dabei' : 'Wo gehört die Platte hin?'

  const intro = isClosed
    ? result ? 'Du behältst die Platte.' : result === false ? 'Die Platte ist weg.' : isActive ? 'Du hast nichts einsortiert.' : 'Ab der nächsten Runde rätst du mit.'
    : round.status === 'waiting'
      ? `${dj} legt gleich auf. Du kannst dich schon in deiner Kiste umsehen.`
      : !isActive ? 'Ab der nächsten Runde rätst du mit.'
      : locked === null ? `${dj} legt auf. Hör zu und sortiere ein.`
      : waitingFor > 0 ? `Einsortiert. Es ${waitingFor === 1 ? 'fehlt noch einer' : `fehlen noch ${waitingFor}`}.` : 'Einsortiert.'

  return (
    <Screen
      back={false}
      eyebrow={roundLabel(room, round.number)}
      corner={<PauseButton state={state} busy={busy} run={run} />}
      title={title}
      intro={intro}
      aside={<Countdown seconds={secondsLeft} />}
      actions={
        isClosed ? (
          <NextRoundButton state={state} round={round} busy={busy} run={run} />
        ) : isActive && locked === null ? (
          <>
            <ArrowButton direction="up" aria-label="Eine Lücke nach oben, früher" disabled={!canMove || position === 0} onClick={() => setPosition(position - 1)} />
            <ArrowButton direction="down" aria-label="Eine Lücke nach unten, später" disabled={!canMove || position === timeline.length} onClick={() => setPosition(position + 1)} />
            <Button disabled={busy || !canMove || round.status !== 'guessing'} onClick={() => void run(() => api.submitAnswer(room.id, round.number, position))}>
              {round.status === 'waiting' ? 'Moment …' : 'Einsortieren'}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="space-y-7">
        {offline && <Notice>Keine Verbindung. Wir versuchen es weiter.</Notice>}
        {error && <Notice>{error}</Notice>}

        {isClosed && round.song && (
          <>
            <RevealedSong song={round.song} />
            <Standings state={state} showResults />
            <h2 className="text-xl font-extrabold">Deine Kiste</h2>
          </>
        )}
        <div className="-mx-1">
          {isClosed || !isActive ? (
            <Timeline cards={timeline} />
          ) : (
            <Timeline cards={timeline} position={locked ?? position} onMove={canMove ? setPosition : undefined} />
          )}
        </div>

        <div className="space-y-2.5">
          {isHost && !isClosed && (
            <QuietButton disabled={busy} onClick={() => void run(() => api.skipRound(room.id, round.number))}>
              {room.music_mode === 'fest' ? 'Runde mit neuem Song starten' : `${dj} ist weg? Anderen DJ nehmen`}
            </QuietButton>
          )}
          <LeaveButton disabled={busy} onLeave={() => void run(onLeave)} />
        </div>
      </div>
    </Screen>
  )
}
