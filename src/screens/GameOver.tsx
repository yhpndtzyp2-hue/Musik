import { useState } from 'react'
import { Button } from '../components/Button'
import { HostSettings } from '../components/HostSettings'
import { LeaveButton, QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { Screen } from '../components/Screen'
import { Standings } from '../components/Standings'
import { Timeline } from '../components/Timeline'
import { api } from '../game/api'
import { useAction } from '../game/useAction'
import type { RoomViewProps } from './Lobby'

const list = new Intl.ListFormat('de')

export function GameOver({ state, offline, refresh, onLeave }: RoomViewProps) {
  const { room, players, winners, timeline, me } = state
  const { busy, error, run } = useAction(refresh)
  const [showSettings, setShowSettings] = useState(false)
  const isHost = room.host_id === me
  const host = players.find((player) => player.id === room.host_id)?.name ?? 'Der Host'

  const names = players.filter((player) => winners?.includes(player.id)).map((player) => player.name)
  const title =
    winners?.length === 1 && winners[0] === me ? 'Du hast gewonnen'
      : names.length > 1 ? `Gleichstand: ${list.format(names)}`
      : `${names[0] ?? 'Niemand'} gewinnt`

  return (
    <Screen
      back={false}
      eyebrow="Spiel vorbei"
      title={title}
      actions={
        isHost ? (
          <Button disabled={busy || players.length < 2} onClick={() => void run(() => api.startGame(room.id))}>
            Revanche
          </Button>
        ) : (
          <p role="status" className="flex min-h-16 flex-1 items-center justify-center text-center text-lg font-bold">
            {host} kann eine Revanche starten
          </p>
        )
      }
    >
      <div className="space-y-8">
        {offline && <Notice>Keine Verbindung. Wir versuchen es weiter.</Notice>}
        {error && <Notice>{error}</Notice>}
        <Standings state={state} />
        {timeline.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-extrabold">Deine Kiste</h2>
            <div className="-mx-1">
              <Timeline cards={timeline} />
            </div>
          </section>
        )}
        {isHost && showSettings && <HostSettings state={state} busy={busy} run={run} />}
        <div className="space-y-2.5">
          {isHost && !showSettings && <QuietButton onClick={() => setShowSettings(true)}>Einstellungen ändern</QuietButton>}
          <LeaveButton disabled={busy} onLeave={() => void run(onLeave)} />
        </div>
      </div>
    </Screen>
  )
}
