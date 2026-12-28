import { useEffect } from 'react'

/** Lässt den Bildschirm während des Spiels an, wenn das Handy es unterstützt. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let stopped = false
    const request = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (stopped) await lock.release()
      } catch {
        // Zum Beispiel im Stromsparmodus, dann geht der Bildschirm eben aus.
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [])
}
