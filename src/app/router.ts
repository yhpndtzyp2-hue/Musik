import { useSyncExternalStore } from 'react'

export const paths = {
  home: '/',
  create: '/erstellen',
  join: '/beitreten',
  howTo: '/anleitung',
  linkTest: '/link-test',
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

export function navigate(path: string) {
  if (path !== window.location.pathname + window.location.search) {
    window.history.pushState(null, '', path)
  }
  window.scrollTo(0, 0)
  listeners.forEach((listener) => listener())
}

/** Aktueller Pfad ohne Schrägstrich am Ende. */
export function usePath(): string {
  const path = useSyncExternalStore(subscribe, () => window.location.pathname)
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}
