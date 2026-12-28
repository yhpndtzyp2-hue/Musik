import type { PlayerInfo, RoomInfo } from '../game/types'

/** Eigene Farbe je Spieler, dieselben Töne wie bei den Plattenhüllen. */
const colors = ['#FFB81F', '#F7B7CE', '#8FD6E8', '#FF8A3D', '#F4F1FF', '#7FD1AE', '#D9B8FF', '#FFE27A']

interface Props {
  players: readonly PlayerInfo[]
  room: RoomInfo
  me: string
}

export function PlayerList({ players, room, me }: Props) {
  return (
    <ul className="space-y-1.5">
      {players.map((player) => {
        const notes = [
          player.id === room.host_id && 'Host',
          player.id === room.music_user && 'Musik-Handy',
          !player.online && 'gerade weg',
        ].filter(Boolean)
        return (
          <li
            key={player.id}
            style={{ background: colors[player.color % colors.length] }}
            className={`flex min-h-14 items-center justify-between gap-3 rounded-huelle px-4 text-vinyl ${player.online ? '' : 'opacity-60'}`}
          >
            <span className="min-w-0 truncate text-xl font-extrabold">
              {player.name}
              {player.id === me && <span className="font-medium"> (du)</span>}
            </span>
            {notes.length > 0 && <span className="flex-none font-semibold">{notes.join(', ')}</span>}
          </li>
        )
      })}
    </ul>
  )
}
