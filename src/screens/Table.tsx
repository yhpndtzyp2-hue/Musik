import { useEffect, useState } from 'react'
import { useWakeLock } from '../lib/useWakeLock'
import { TableGame } from '../table/TableGame'
import { TableOver } from '../table/TableOver'
import { TableSetup } from '../table/TableSetup'
import type { RoomViewProps } from './Lobby'

/** Alles, was auf dem Tablet passiert: aufbauen, spielen, Ergebnis. */
export function Table(props: RoomViewProps) {
  const { room, round } = props.state
  const [isEditing, setIsEditing] = useState(false)
  useWakeLock()
  useEffect(() => {
    if (room.status === 'playing') setIsEditing(false)
  }, [room.status])

  if (room.status === 'playing' && round) return <TableGame {...props} round={round} />
  if (room.status === 'finished' && !isEditing) return <TableOver {...props} onEdit={() => setIsEditing(true)} />
  return <TableSetup {...props} />
}
