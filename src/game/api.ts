import { ensureSignedIn, supabase } from '../lib/supabase'
import { toGameError } from './errors'
import type { MusicMode, RoomState, Settings } from './types'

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
  joinRoom: (code: string, name: string) => call<Entry>('join_room', { p_code: code, p_name: name }),
  leaveRoom: (room: string) => call<void>('leave_room', { p_room: room }),
  roomState: (room: string) => call<RoomState>('get_room_state', { p_room: room }),
  heartbeat: (room: string) => call<{ version: number }>('heartbeat', { p_room: room }),
  claimHost: (room: string) => call<boolean>('claim_host', { p_room: room }),
  updateSettings: (room: string, { rounds, seconds, musicMode, musicUser }: Settings) =>
    call<void>('update_settings', {
      p_room: room,
      p_rounds: rounds,
      p_seconds: seconds,
      p_music_mode: musicMode,
      p_music_user: musicUser,
    }),
  startGame: (room: string) => call<void>('start_game', { p_room: room }),
}
