import { toGameError } from '../game/errors'
import { ensureSignedIn, supabase } from './supabase'

/** Meldet der ganzen App, dass der Server dieses Gerät nicht mehr reinlässt. */
export const lockedOut = 'zugang-verloren'

async function request<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}

/** Ruft eine Funktion auf dem Server auf und meldet das Gerät vorher an, falls nötig. */
export async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  try {
    await ensureSignedIn()
    return await request<T>(fn, args)
  } catch (reason) {
    const error = toGameError(reason)
    if (error.key === 'no_access') window.dispatchEvent(new Event(lockedOut))
    throw error
  }
}

/** Fragt nach, ohne dafür ein neues Konto anzulegen. */
export async function peek<T>(fn: string): Promise<T> {
  try {
    return await request<T>(fn, {})
  } catch (reason) {
    throw toGameError(reason)
  }
}
