import { useSyncExternalStore } from 'react'

export const roomPath = (code: string) => `/raum/${code}`

export const paths = {
  home: '/',
  create: '/erstellen',
  join: '/beitreten',
  music: '/musik',
  howTo: '/anleitung',
  owner: '/besitzer',
  songs: '/besitzer/lieder',
  linkTest: '/link-test',
  playerTest: '/player-test',
} as const

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

/** Mit `replace` landet man über „Zurück“ nicht noch einmal auf der alten Ansicht. */
export function navigate(path: string, { replace = false } = {}) {
  if (path !== window.location.pathname + window.location.search) {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', path)
  }
  window.scrollTo(0, 0)
  listeners.forEach((listener) => listener())
}

/** Aktueller Pfad ohne Schrägstrich am Ende. */
export function usePath(): string {
  const path = useSyncExternalStore(subscribe, () => window.location.pathname)
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}
