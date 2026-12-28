import { useRef } from 'react'
import { RequestBar } from '../access/RequestBar'
import { LeaveButton, QuietButton } from '../components/LeaveButton'
import { frozenTime, PauseIcon, ResumeButton } from '../components/Pause'
import { api } from '../game/api'
import type { RoundInfo } from '../game/types'
import { useAction } from '../game/useAction'
import { useRoundClock } from '../game/useRoundClock'
import type { RoomViewProps } from '../screens/Lobby'
import { pointerAngle, tableLayout, turnForward, type Box, type TableLayout } from './layout'
import { MusicPhoneCard } from './MusicPhoneCard'
import { Tray, WaitingSeat } from './SeatTray'
import { Stage } from './Stage'
import { TurnSeat } from './TurnSeat'

/** Der Spieltisch: ein Bereich je Person, in der Mitte die Platte mit der Restzeit. */
export function TableGame({ state, offline, clockOffset, refresh, onLeave, round }: RoomViewProps & { round: RoundInfo }) {
  const { room, players, timelines } = state
  const { busy, error, run } = useAction(refresh)
  const secondsLeft = useRoundClock(state, clockOffset, refresh)

  const seated = players.filter((player) => player.seat !== null)
  const active = Math.max(0, seated.findIndex((player) => player.id === round.turn_id))
  const next = (active + 1) % seated.length
  const isClosed = round.status === 'closed'
  const phone = players.find((player) => player.id === room.music_user)
  const isPaused = room.paused_at !== null

  const problem = error ?? (offline ? 'Keine Verbindung, wir versuchen es weiter' : !isClosed && phone && !phone.online ? 'Das Musik-Handy antwortet nicht' : null)

  return (
    <Stage>
      {({ width, height, scale, rotation }) => {
        const layout = tableLayout(seated.length, active, width, height)
        const mine = layout.seats[active]!
        return (
          <>
            <Turntable
              layout={layout}
              seat={mine}
              text={isClosed ? String(round.song?.year ?? '') : secondsLeft === null ? '?' : String(secondsLeft)}
              label={secondsLeft === null ? undefined : `Noch ${secondsLeft} Sekunden`}
            />
            <button
              type="button"
              aria-label="Pause"
              disabled={busy}
              onClick={() => void run(() => api.pause(room.id))}
              style={{
                left: layout.center.x + layout.center.width / 2 - 76,
                top: layout.center.y - layout.center.height / 2 + 16,
                transform: `rotate(${mine.rotation}deg)`,
              }}
              className="absolute flex size-15 items-center justify-center rounded-knopf bg-kiste-dunkel text-white active:brightness-125"
            >
              <PauseIcon size={30} />
            </button>

            {seated.map((player, index) => {
              const cards = timelines?.[player.id] ?? []
              const box = layout.seats[index]!
              return (
                <Tray key={player.id} box={box} name={player.name} isActive={index === active}>
                  {index === active ? (
                    <TurnSeat
                      key={round.number}
                      player={player}
                      cards={cards}
                      room={room}
                      round={round}
                      box={box}
                      screen={{ rotation: rotation + box.rotation, scale }}
                      seatCount={seated.length}
                      next={seated[next]!}
                      secondsLeft={secondsLeft}
                      problem={problem}
                      busy={busy || isPaused}
                      onPlace={(position) => void run(() => api.submitAnswer(room.id, round.number, position))}
                      onContinue={() => void run(() => api.nextRound(room.id, round.number))}
                    />
                  ) : (
                    <WaitingSeat player={player} cards={cards} box={box} isNext={isClosed && !round.is_last && index === next} />
                  )}
                </Tray>
              )
            })}

            {(isPaused || !phone) && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#101d66]/95">
                <div role="dialog" aria-label={phone ? 'Pause' : 'Musik-Handy fehlt'} className="w-[460px] space-y-3" style={{ transform: `rotate(${mine.rotation}deg)` }}>
                  <h2 className="text-[34px] leading-10 font-extrabold">{phone ? 'Pause' : 'Das Musik-Handy ist weg'}</h2>
                  {error && <p role="alert" className="text-lg font-semibold text-fehler">{error}</p>}
                  {phone && (
                    <>
                      <p className="text-lg leading-6 text-kiste-hell">
                        {secondsLeft === null ? 'Das Spiel steht, bis ihr weiterspielt.' : frozenTime(secondsLeft)}
                      </p>
                      <ResumeButton state={state} busy={busy} run={run} />
                    </>
                  )}
                  <RequestBar className="rounded-knopf px-4 py-3" />
                  <MusicPhoneCard state={state} />
                  {phone && !isClosed && (
                    <QuietButton disabled={busy} onClick={() => void run(() => api.skipRound(room.id, round.number))}>
                      Anderen Song nehmen
                    </QuietButton>
                  )}
                  <LeaveButton label="Tisch schließen" confirm="Wirklich schließen? Das Spiel ist dann weg." disabled={busy} onLeave={() => void run(onLeave)} />
                </div>
              </div>
            )}
          </>
        )
      }}
    </Stage>
  )
}

/** Platte in der Tischmitte. Ihre Spitze wandert im Uhrzeigersinn zur Person, die dran ist. */
function Turntable({ layout: { center }, seat, text, label }: { layout: TableLayout; seat: Box; text: string; label: string | undefined }) {
  const angle = useRef<number>(undefined)
  const target = pointerAngle(center, seat)
  angle.current = angle.current === undefined ? target : turnForward(angle.current, target)
  const radius = Math.min(170, Math.min(center.width, center.height) / 2 - 34)
  const isLow = label !== undefined && Number(text) <= 10

  return (
    <div
      className="absolute transition-[left,top] duration-500 ease-out motion-reduce:transition-none"
      style={{ left: center.x - radius, top: center.y - radius, width: 2 * radius, height: 2 * radius }}
    >
      <svg aria-hidden="true" viewBox="0 0 280 280" className="absolute inset-0 overflow-visible">
        <path
          d="M103 262 140 318 177 262Z"
          fill="#FFB81F"
          className="origin-[140px_140px] transition-transform duration-700 ease-out motion-reduce:transition-none"
          style={{ transform: `rotate(${angle.current}deg)` }}
        />
        <circle cx="140" cy="140" r="140" fill="#17151A" />
        {[126, 112, 98, 84].map((r) => (
          <circle key={r} cx="140" cy="140" r={r} fill="none" stroke="#3A3640" strokeWidth="2" />
        ))}
        <circle cx="140" cy="140" r="64" fill={isLow ? '#FFFFFF' : '#FFB81F'} />
      </svg>
      <p
        role={label ? 'timer' : undefined}
        aria-label={label}
        className="schrift-breit absolute inset-0 flex items-center justify-center text-gelb-tinte tabular-nums"
        style={{ transform: `rotate(${seat.rotation}deg)`, fontSize: radius * (text.length > 3 ? 0.26 : 0.42) }}
      >
        {text}
      </p>
    </div>
  )
}
