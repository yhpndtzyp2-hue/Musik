import { call, peek } from '../lib/rpc'
import type { Access, AccessEntry } from './types'

export const accessApi = {
  state: () => peek<Access>('access_state'),
  request: (name: string) => call<void>('request_access', { p_name: name }),
  /** Liefert false, wenn das Passwort nicht stimmt. */
  becomeOwner: (password: string) => call<boolean>('become_owner', { p_password: password }),
  /** Der Code ist nur nötig, wenn dieses Gerät noch nicht dem Besitzer gehört. Liefert false, wenn er nicht stimmt. */
  setPassword: (password: string, setupCode: string | null = null) =>
    call<boolean>('set_owner_password', { p_password: password, p_setup: setupCode }),
  list: () => call<AccessEntry[]>('list_access'),
  decide: (ids: string[], allow: boolean) => call<void>('decide_access', { p_users: ids, p_allow: allow }),
}
