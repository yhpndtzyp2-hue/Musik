/** Antwort von get_room_state. Muss zur gleichnamigen Funktion in supabase/migrations passen. */
export type MusicMode = 'wechsel' | 'fest'
export type RoomStatus = 'lobby' | 'playing' | 'finished'

export interface RoomInfo {
  id: string
  code: string
  status: RoomStatus
  host_id: string
  music_mode: MusicMode
  music_user: string | null
  rounds_total: number
  guess_seconds: number
  current_round: number
  version: number
}

export interface PlayerInfo {
  id: string
  name: string
  color: number
  online: boolean
  in_ranking: boolean
  cards: number
  answered: boolean
  active: boolean
}

export interface RoundInfo {
  number: number
  dj_id: string
  status: 'waiting' | 'guessing' | 'closed'
  started_at: string | null
  ends_at: string | null
  my_position: number | null
  song: { year: number; title: string; artist: string } | null
  results: Record<string, boolean> | null
}

export interface RoomState {
  server_time: string
  me: string
  room: RoomInfo
  players: PlayerInfo[]
  winners: string[] | null
  timeline: { year: number; title: string; artist: string; round: number }[]
  round: RoundInfo | null
}

export interface Settings {
  rounds: number
  seconds: number
  musicMode: MusicMode
  musicUser: string | null
}

export const limits = {
  rounds: { min: 1, max: 60 },
  seconds: { min: 15, max: 180, step: 15 },
} as const
