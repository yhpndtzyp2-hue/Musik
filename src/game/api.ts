import { ensureSignedIn, supabase } from '../lib/supabase'
import { toGameError } from './errors'
import type { MusicMode, RoomState, Settings } from './types'

/** Links zum Song der Runde. Nur der DJ bekommt sie. */
export interface SongLinks {
  youtube?: string
  spotify?: string
}

interface Entry {
  room_id: string
  code: string
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  try {
    await ensureSignedIn()
    const { data, error } = await supabase.rpc(fn, args)
    if (error) throw error
    return data as T
  } catch (error) {
    throw toGameError(error)
  }
}

export const api = {
  createRoom: (name: string, musicMode: MusicMode) =>
    call<Entry>('create_room', { p_name: name, p_music_mode: musicMode }),
  createTable: () => call<Entry>('create_table', {}),
  joinTable: (code: string) => call<Entry>('join_table', { p_code: code }),
  startTable: (room: string, names: string[], { rounds, seconds, target }: Pick<Settings, 'rounds' | 'seconds' | 'target'>) =>
    call<void>('start_table', { p_room: room, p_names: names, p_rounds: rounds, p_seconds: seconds, p_target: target }),
  joinRoom: (code: string, name: string) => call<Entry>('join_room', { p_code: code, p_name: name }),
  leaveRoom: (room: string) => call<void>('leave_room', { p_room: room }),
  roomState: (room: string) => call<RoomState>('get_room_state', { p_room: room }),
  heartbeat: (room: string) => call<{ version: number }>('heartbeat', { p_room: room }),
  claimHost: (room: string) => call<boolean>('claim_host', { p_room: room }),
  updateSettings: (room: string, { rounds, seconds, target, musicMode, musicUser }: Settings) =>
    call<void>('update_settings', {
      p_room: room,
      p_rounds: rounds,
      p_seconds: seconds,
      p_music_mode: musicMode,
      p_music_user: musicUser,
      p_target: target,
    }),
  startGame: (room: string) => call<void>('start_game', { p_room: room }),
  djSong: (room: string) => call<SongLinks>('get_dj_song', { p_room: room }),
  startRound: (room: string, round: number) => call<void>('start_round', { p_room: room, p_round: round }),
  replaceSong: (room: string, round: number) => call<void>('replace_song', { p_room: room, p_round: round }),
  submitAnswer: (room: string, round: number, position: number) =>
    call<boolean>('submit_answer', { p_room: room, p_round: round, p_position: position }),
  closeRound: (room: string) => call<boolean>('close_round', { p_room: room }),
  nextRound: (room: string, round: number) => call<void>('next_round', { p_room: room, p_round: round }),
  skipRound: (room: string, round: number) => call<void>('skip_round', { p_room: room, p_round: round }),
}
