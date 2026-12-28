import { useEffect, useSyncExternalStore } from 'react'
import { lockedOut } from '../lib/rpc'
import { accessApi } from './api'
import type { Access } from './types'

interface Snapshot {
  /** Null, bis der Server zum ersten Mal geantwortet hat. */
  access: Access | null
  offline: boolean
}

const KEY = 'zugang'
const OWNER = 'besitzer'

/** Wer schon Zugang hatte, sieht die App sofort. Ob das noch stimmt, prüft der Server trotzdem. */
function recall(): Access | null {
  try {
    const saved = localStorage.getItem(KEY)
    return saved ? { closed: true, status: 'allowed', owner: saved === OWNER, name: null, waiting: [] } : null
  } catch {
    return null
  }
}

function remember({ closed, status, owner }: Access) {
  try {
    if (closed && status === 'allowed') localStorage.setItem(KEY, owner ? OWNER : 'gast')
    else localStorage.removeItem(KEY)
  } catch {
    // Ohne Speicher wartet man beim Öffnen kurz auf die Antwort des Servers.
  }
}

let snapshot: Snapshot = { access: recall(), offline: false }
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function publish(next: Snapshot) {
  // Nur bei echten Änderungen, sonst zeichnet jede Nachfrage die ganze App neu.
  if (JSON.stringify(next) === JSON.stringify(snapshot)) return
  snapshot = next
  listeners.forEach((listener) => listener())
}

let sent = 0
let applied = 0

export async function refreshAccess(): Promise<void> {
  const id = ++sent
  const access = await accessApi.state().catch(() => null)
  // Antworten können sich überholen, eine ältere darf keine neuere ersetzen.
  if (id < applied) return
  applied = id
  if (access) remember(access)
  publish(access ? { access, offline: false } : { ...snapshot, offline: true })
}

export function useAccess(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot)
}

/** Hält den Zugang aktuell. Einmal in der App, regelmäßig nur für den, der auf etwas wartet. */
export function useAccessWatch(): void {
  const { access, offline } = useAccess()
  const pause = offline ? 4_000 : access?.owner ? 5_000 : access?.status === 'waiting' ? 2_500 : access?.status === 'denied' ? 15_000 : null

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const check = async () => {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') await refreshAccess()
      clearTimeout(timer)
      if (!stopped && pause !== null) timer = setTimeout(check, pause)
    }
    const wakeUp = () => {
      if (document.visibilityState === 'visible') void check()
    }

    void check()
    document.addEventListener('visibilitychange', wakeUp)
    window.addEventListener('online', wakeUp)
    window.addEventListener(lockedOut, wakeUp)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wakeUp)
      window.removeEventListener('online', wakeUp)
      window.removeEventListener(lockedOut, wakeUp)
    }
  }, [pause])
}
