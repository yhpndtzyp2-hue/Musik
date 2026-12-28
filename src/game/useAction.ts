import { useCallback, useState } from 'react'
import { toGameError } from './errors'

/** Führt eine Aktion auf dem Server aus, lädt danach den Raum neu und merkt sich Fehler. */
export function useAction(refresh: () => Promise<boolean>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setBusy(true)
      setError(undefined)
      try {
        await action()
      } catch (reason) {
        setError(toGameError(reason).message)
      } finally {
        await refresh()
        setBusy(false)
      }
    },
    [refresh],
  )

  return { busy, error, run }
}
