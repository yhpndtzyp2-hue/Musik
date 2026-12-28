import { RequestBar } from '../access/RequestBar'
import { api } from '../game/api'
import type { RoomState } from '../game/types'
import { useAction } from '../game/useAction'
import { Button } from './Button'
import { Notice } from './Notice'
import { Vinyl } from './Vinyl'

interface Props {
  state: RoomState
  busy: boolean
  run: (action: () => Promise<unknown>) => Promise<void>
}

export function PauseIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 18 18" fill="currentColor">
      <path d="M3 1h4v16H3zM11 1h4v16h-4z" />
    </svg>
  )
}

/** Hält das Spiel für alle an. Steht oben rechts und ist in der Pause weg. */
export function PauseButton({ state: { room }, busy, run }: Props) {
  if (room.paused_at) return null
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void run(() => api.pause(room.id))}
      className="flex min-h-11 items-center gap-2 rounded-knopf border-2 border-kiste-hell/50 px-3 font-bold text-kiste-hell active:translate-y-px disabled:opacity-60"
    >
      <PauseIcon />
      Pause
    </button>
  )
}

export function ResumeButton({ state: { room }, busy, run }: Props) {
  return (
    <Button disabled={busy} className="w-full" onClick={() => void run(() => api.resume(room.id))}>
      Weiterspielen
    </Button>
  )
}

/** Sagt, dass keine Zeit verloren geht. */
export const frozenTime = (secondsLeft: number) => `Die Zeit steht bei ${secondsLeft} ${secondsLeft === 1 ? 'Sekunde' : 'Sekunden'}.`

/** Wer angehalten hat und wie viel Zeit noch bleibt. */
export function pauseText({ room, players, me }: RoomState, secondsLeft: number | null): string {
  // Am Tisch drücken Geräte, keine Personen.
  const name = room.kind === 'handys' && players.find((player) => player.id === room.paused_by)?.name
  const who = !name ? 'Das Spiel ist angehalten.' : room.paused_by === me ? 'Du hast das Spiel angehalten.' : `${name} hat das Spiel angehalten.`
  return secondsLeft === null ? who : `${who} ${frozenTime(secondsLeft)}`
}

/** Pausenbild für alle, die raten. Es verdeckt die Kiste, damit niemand in Ruhe weiterüberlegt. */
export function PauseScreen({ state, refresh, secondsLeft }: { state: RoomState; refresh: () => Promise<boolean>; secondsLeft: number | null }) {
  const { busy, error, run } = useAction(refresh)
  return (
    <div role="dialog" aria-modal="true" aria-label="Pause" className="fixed inset-0 z-30 overflow-y-auto bg-kiste">
      <div className="mx-auto flex min-h-full max-w-md flex-col">
        <RequestBar />
        <div className="flex flex-1 flex-col items-center justify-center px-[22px] py-8 text-center">
          <Vinyl label="#FFB81F" className="w-56" />
          <h1 className="mt-8 text-[40px] leading-11 font-extrabold">Pause</h1>
          <p className="mt-3 max-w-72 text-lg leading-6 text-kiste-hell">{pauseText(state, secondsLeft)}</p>
        </div>
        <footer className="space-y-3 px-[18px] pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
          {error && <Notice>{error}</Notice>}
          <ResumeButton state={state} busy={busy} run={run} />
        </footer>
      </div>
    </div>
  )
}
