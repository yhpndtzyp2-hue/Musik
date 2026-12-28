import { useEffect, useState } from 'react'

/** Restzeit nach der Uhr des Servers, damit sie auf allen Handys gleich läuft. */
export function useSecondsLeft(endsAt: string | null | undefined, clockOffset: number): number | null {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!endsAt) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [endsAt])

  if (!endsAt) return null
  return Math.max(0, Math.ceil((Date.parse(endsAt) - now - clockOffset) / 1000))
}
