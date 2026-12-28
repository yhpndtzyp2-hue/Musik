import { useCallback, useEffect, useRef, useState } from 'react'
import { ensureSignedIn, supabase } from '../lib/supabase'
import { api } from './api'
import { toGameError, type GameError } from './errors'
import type { RoomState } from './types'

const LIVE_INTERVAL = 15_000
/** Ohne Live-Kanal oder nach einem Fehler wird öfter nachgefragt. */
const POLL_INTERVAL = 4_000

export interface RoomConnection {
  state: RoomState | null
  /** Verbindung weg, der letzte Stand wird weiter gezeigt. */
  offline: boolean
  /** Raum gelöscht oder nicht mehr dabei. */
  gone: GameError | null
  /** Unterschied zwischen der Uhr des Servers und der des Handys in Millisekunden. */
  clockOffset: number
  refresh: () => Promise<boolean>
}

/**
 * Hält den Raumstand aktuell: Live-Nachrichten stoßen das Neuladen an, ein Lebenszeichen
 * fängt verpasste Nachrichten auf, und beim Zurückkommen in die App wird sofort neu geladen.
 */
export function useRoom(roomId: string): RoomConnection {
  const [state, setState] = useState<RoomState | null>(null)
  const [offline, setOffline] = useState(false)
  const [gone, setGone] = useState<GameError | null>(null)
  const [clockOffset, setClockOffset] = useState(0)
  const bestTrip = useRef(Infinity)

  /** Liefert false, wenn der Server nicht erreichbar war. */
  const refresh = useCallback(async (): Promise<boolean> => {
    try {
      const sentAt = Date.now()
      const next = await api.roomState(roomId)
      // Die schnellste Antwort liefert die genaueste Uhrzeit.
      const trip = Date.now() - sentAt
      if (trip < bestTrip.current) {
        bestTrip.current = trip
        setClockOffset(Date.parse(next.server_time) - sentAt - trip / 2)
      }
      // Antworten können sich überholen, ein älterer Stand darf keinen neueren ersetzen.
      setState((old) => (old && old.room.id === next.room.id && old.room.version > next.room.version ? old : next))
      setOffline(false)
      const host = next.players.find((player) => player.id === next.room.host_id)
      if (next.room.kind === 'handys' && host && !host.online && (await api.claimHost(roomId))) return await refresh()
      return true
    } catch (reason) {
      const error = toGameError(reason)
      if (error.key === 'room_not_found' || error.key === 'not_a_member') setGone(error)
      // Ohne Zugang zeigt die App gleich die Tür.
      else if (error.key !== 'no_access') setOffline(true)
      return false
    }
  }, [roomId])

  useEffect(() => {
    let stopped = false
    let live = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const beat = async () => {
      clearTimeout(timer)
      if (stopped) return
      let reached = true
      if (document.visibilityState === 'visible') {
        await api.heartbeat(roomId).catch(() => undefined)
        if (!stopped) reached = await refresh()
      }
      // Beim Zurückkommen kann schon ein neuer Durchlauf gestartet sein.
      clearTimeout(timer)
      if (!stopped) timer = setTimeout(beat, live && reached ? LIVE_INTERVAL : POLL_INTERVAL)
    }

    const channel = supabase.channel(`room:${roomId}`, { config: { private: true } })
    channel.on('broadcast', { event: 'changed' }, () => void refresh())
    ensureSignedIn()
      .then(() => {
        if (stopped) return
        channel.subscribe((status) => {
          const connected = status === 'SUBSCRIBED'
          if (connected && !live) void refresh()
          live = connected
        })
      })
      .catch(() => undefined)

    const wakeUp = () => {
      if (document.visibilityState === 'visible') void beat()
    }
    void beat()
    document.addEventListener('visibilitychange', wakeUp)
    window.addEventListener('online', wakeUp)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wakeUp)
      window.removeEventListener('online', wakeUp)
      void supabase.removeChannel(channel)
    }
  }, [roomId, refresh])

  return { state, offline, gone, clockOffset, refresh }
}
