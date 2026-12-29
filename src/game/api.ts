import { call } from '../lib/rpc'
import type { MusicMode, RoomState, Settings, TableRules } from './types'

/** Links zum Song der Runde. Nur der DJ bekommt sie. */
export interface SongLinks {
  youtube?: string
  spotify?: string
}

interface Entry {
  room_id: string
  code: string
}

export const api = {
  createRoom: (name: string, musicMode: MusicMode) =>
    call<Entry>('create_room', { p_name: name, p_music_mode: musicMode }),
  createTable: () => call<Entry>('create_table'),
  joinTable: (code: string) => call<Entry>('join_table', { p_code: code }),
  startTable: (room: string, names: string[], { rounds, seconds, target, categories }: TableRules) =>
    call<void>('start_table', {
      p_room: room,
      p_names: names,
      p_rounds: rounds,
      p_seconds: seconds,
      p_target: target,
      p_categories: categories,
    }),
  joinRoom: (code: string, name: string) => call<Entry>('join_room', { p_code: code, p_name: name }),
  leaveRoom: (room: string) => call<void>('leave_room', { p_room: room }),
  roomState: (room: string) => call<RoomState>('get_room_state', { p_room: room }),
  heartbeat: (room: string) => call<{ version: number }>('heartbeat', { p_room: room }),
  claimHost: (room: string) => call<boolean>('claim_host', { p_room: room }),
  updateSettings: (room: string, { rounds, seconds, target, categories, musicMode, musicUser }: Settings) =>
    call<void>('update_settings', {
      p_room: room,
      p_rounds: rounds,
      p_seconds: seconds,
      p_music_mode: musicMode,
      p_music_user: musicUser,
      p_target: target,
      p_categories: categories,
    }),
  startGame: (room: string) => call<void>('start_game', { p_room: room }),
  djSong: (room: string) => call<SongLinks>('get_dj_song', { p_room: room }),
  startRound: (room: string, round: number) => call<void>('start_round', { p_room: room, p_round: round }),
  /** Mit Fehlernummer und Link merkt sich der Server, dass das Video gesperrt ist. */
  replaceSong: (room: string, round: number, error: number | null = null, url: string | null = null) =>
    call<void>('replace_song', { p_room: room, p_round: round, p_error: error, p_url: url }),
  pause: (room: string) => call<void>('pause_game', { p_room: room }),
  resume: (room: string) => call<void>('resume_game', { p_room: room }),
  submitAnswer: (room: string, round: number, position: number) =>
    call<boolean>('submit_answer', { p_room: room, p_round: round, p_position: position }),
  closeRound: (room: string) => call<boolean>('close_round', { p_room: room }),
  nextRound: (room: string, round: number) => call<void>('next_round', { p_room: room, p_round: round }),
  skipRound: (room: string, round: number) => call<void>('skip_round', { p_room: room, p_round: round }),
}
