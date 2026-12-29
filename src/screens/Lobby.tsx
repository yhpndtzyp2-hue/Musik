import { useState } from 'react'
import { appName } from '../app/name'
import { paths } from '../app/router'
import { Button } from '../components/Button'
import { HostSettings, settingsOf } from '../components/HostSettings'
import { LeaveButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { PlayerList } from '../components/PlayerList'
import { QrCode } from '../components/QrCode'
import { Screen } from '../components/Screen'
import { api } from '../game/api'
import { djHint, endingText, musicText } from '../game/settings'
import type { RoomState } from '../game/types'
import { useAction } from '../game/useAction'

export interface RoomViewProps {
  state: RoomState
  offline: boolean
  /** Unterschied zwischen der Uhr des Servers und der des Handys in Millisekunden. */
  clockOffset: number
  refresh: () => Promise<boolean>
  onLeave: () => Promise<void>
}

export function Lobby({ state, offline, refresh, onLeave }: RoomViewProps) {
  const { room, players, me } = state
  const isHost = room.host_id === me
  const host = players.find((player) => player.id === room.host_id)
  const inviteLink = `${window.location.origin}${paths.join}?code=${room.code}`

  const settings = settingsOf(state)

  const { busy, error, run } = useAction(refresh)
  const [copied, setCopied] = useState(false)

  const invite = async () => {
    const data = { title: appName, text: `Spiel mit, der Code ist ${room.code}.`, url: inviteLink }
    try {
      if (navigator.share) {
        await navigator.share(data)
      } else {
        await navigator.clipboard.writeText(inviteLink)
        setCopied(true)
      }
    } catch {
      // Abgebrochenes Teilen ist kein Fehler.
    }
  }

  return (
    <Screen
      title="Lobby"
      actions={
        isHost ? (
          <Button disabled={busy || players.length < 2} onClick={() => void run(() => api.startGame(room.id))}>
            {players.length < 2 ? 'Warte auf Mitspieler' : 'Spiel starten'}
          </Button>
        ) : (
          <p role="status" className="flex min-h-16 flex-1 items-center justify-center text-center text-lg font-bold">
            {host?.name ?? 'Der Host'} startet das Spiel
          </p>
        )
      }
    >
      <div className="space-y-8">
        {offline && <Notice>Keine Verbindung. Wir versuchen es weiter.</Notice>}
        {error && <Notice>{error}</Notice>}

        <section aria-label="Einladen" className="flex items-stretch gap-4">
          <div className="w-36 flex-none max-[359px]:w-28">
            <QrCode value={inviteLink} label={`QR-Code zum Beitreten, Code ${room.code}`} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <div>
              <p className="font-semibold text-kiste-hell">Code</p>
              <p className="schrift-breit text-[42px] leading-12 tracking-[0.06em] max-[379px]:text-[36px] max-[359px]:text-[34px]">{room.code}</p>
            </div>
            <button
              type="button"
              onClick={() => void invite()}
              className="min-h-14 rounded-knopf bg-white px-4 text-lg font-extrabold text-kiste-dunkel active:translate-y-px"
            >
              {copied ? 'Link kopiert' : 'Einladen'}
            </button>
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-xl font-extrabold">{players.length === 1 ? 'Noch bist du allein' : `${players.length} Spieler`}</h2>
          <PlayerList players={players} room={room} me={me} />
        </section>

        {isHost ? (
          <HostSettings state={state} busy={busy} run={run} />
        ) : (
          <section>
            <h2 className="text-xl font-extrabold">So wird gespielt</h2>
            <p className="mt-1 text-lg leading-7 text-kiste-hell">
              {musicText(state.categories)} {endingText(settings)} Ihr habt je {settings.seconds} Sekunden Ratezeit. {djHint(settings, players.length)}.
            </p>
          </section>
        )}

        <LeaveButton disabled={busy} onLeave={() => void run(onLeave)} />
      </div>
    </Screen>
  )
}
