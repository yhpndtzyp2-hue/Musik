import { useEffect, useState } from 'react'

/** Ganze Sekunden bis zum Ende. In der Pause steht die Uhr. Alle Zeiten sind die des Servers. */
export function secondsUntil(endsAt: string, now: number, pausedAt: string | null): number {
  return Math.max(0, Math.ceil((Date.parse(endsAt) - (pausedAt ? Date.parse(pausedAt) : now)) / 1000))
}

/** Restzeit nach der Uhr des Servers, damit sie auf allen Handys gleich läuft. */
export function useSecondsLeft(endsAt: string | null | undefined, clockOffset: number, pausedAt: string | null): number | null {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endsAt || pausedAt) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [endsAt, pausedAt])

  return endsAt ? secondsUntil(endsAt, now + clockOffset, pausedAt) : null
}
