import { call } from '../lib/rpc'

export interface CheckItem {
  id: string
  url: string
}

/** Antwort von song_check. Titel und Jahr sind nicht dabei, der Besitzer spielt ja selbst mit. */
export interface SongCheckState {
  total: number
  blocked: number
  /** Noch nie geprüft, oder der Song hat seitdem ein anderes Video. */
  open: CheckItem[]
  /** Gesperrt, der zweite Versuch über die normale YouTube-Adresse fehlt noch. */
  retry: (CheckItem & { error: number })[]
}

export const songApi = {
  state: () => call<SongCheckState>('song_check'),
  report: ({ id, url }: CheckItem, error: number | null, plainOk: boolean | null = null) =>
    call<void>('report_song', { p_song: id, p_url: url, p_error: error, p_plain_ok: plainOk }),
  recheck: (onlyBlocked: boolean) => call<void>('recheck_songs', { p_only_blocked: onlyBlocked }),
}
