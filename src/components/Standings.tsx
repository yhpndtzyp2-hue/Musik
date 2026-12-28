import type { PlayerInfo, RoomState } from '../game/types'

interface Props {
  state: RoomState
  /** Bei der Auflösung steht dabei, wer richtig lag. */
  showResults?: boolean
}

function note(player: PlayerInfo, { round, room }: RoomState): string {
  if (player.id === room.music_user) return 'Musik-Handy'
  if (player.id === round?.dj_id) return 'hat aufgelegt'
  if (!player.active) return 'ab nächster Runde'
  const result = round?.results?.[player.id]
  return result === undefined ? 'keine Antwort' : result ? 'richtig' : 'daneben'
}

/** Rangliste, wer die meisten Platten hat, steht oben. */
export function Standings({ state, showResults = false }: Props) {
  // Tablet und Musik-Handy am Spieltisch sind keine Mitspieler.
  const ranked = state.players.filter((player) => state.room.kind === 'handys' || player.seat !== null).sort((a, b) => Number(b.in_ranking) - Number(a.in_ranking) || b.cards - a.cards)
  return (
    <ol className="divide-y-2 divide-white/15">
      {ranked.map((player) => (
        <li key={player.id} className="flex min-h-14 items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-lg font-extrabold">
            {player.name}
            {player.id === state.me && <span className="font-medium"> (du)</span>}
          </span>
          {showResults && <span className="flex-none text-kiste-hell">{note(player, state)}</span>}
          <span className="schrift-breit w-11 flex-none text-right text-[26px] tabular-nums">
            {player.in_ranking ? player.cards : '–'}
          </span>
        </li>
      ))}
    </ol>
  )
}
