import { useEffect, useState } from 'react'
import { paths } from '../app/router'
import { Button } from '../components/Button'
import { ModePicker } from '../components/ModePicker'
import { Notice } from '../components/Notice'
import { PlayerList } from '../components/PlayerList'
import { QrCode } from '../components/QrCode'
import { Screen } from '../components/Screen'
import { Stepper } from '../components/Stepper'
import { api } from '../game/api'
import { toGameError } from '../game/errors'
import { djHint } from '../game/settings'
import { limits, type RoomState, type Settings } from '../game/types'

interface Props {
  state: RoomState
  offline: boolean
  refresh: () => Promise<boolean>
  onLeave: () => Promise<void>
}

export function Lobby({ state, offline, refresh, onLeave }: Props) {
  const { room, players, me } = state
  const isHost = room.host_id === me
  const host = players.find((player) => player.id === room.host_id)
  const inviteLink = `${window.location.origin}${paths.join}?code=${room.code}`

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [copied, setCopied] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  // Zeigt eine Änderung sofort an, bis der Server sie bestätigt hat.
  const [pending, setPending] = useState<Settings>()

  const settings: Settings = pending ?? {
    rounds: room.rounds_total,
    seconds: room.guess_seconds,
    musicMode: room.music_mode,
    musicUser: room.music_user,
  }

  // Die Rückfrage verschwindet von selbst wieder, falls man sich vertippt hat.
  useEffect(() => {
    if (!confirmLeave) return
    const timer = setTimeout(() => setConfirmLeave(false), 4000)
    return () => clearTimeout(timer)
  }, [confirmLeave])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(undefined)
    try {
      await action()
      await refresh()
    } catch (reason) {
      setError(toGameError(reason).message)
    } finally {
      setBusy(false)
      setPending(undefined)
    }
  }

  const change = (part: Partial<Settings>) => {
    const next = { ...settings, ...part }
    setPending(next)
    void run(() => api.updateSettings(room.id, next))
  }

  const invite = async () => {
    const data = { title: 'Musik', text: `Spiel mit, der Code ist ${room.code}.`, url: inviteLink }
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
          <div className="w-36 flex-none">
            <QrCode value={inviteLink} label={`QR-Code zum Beitreten, Code ${room.code}`} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <div>
              <p className="font-semibold text-kiste-hell">Code</p>
              <p className="schrift-breit text-[42px] leading-12 tracking-[0.06em]">{room.code}</p>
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
          <section className="space-y-5">
            <h2 className="text-xl font-extrabold">Einstellungen</h2>
            <Stepper
              label="Runden"
              hint={djHint(settings, players.length)}
              value={settings.rounds}
              {...limits.rounds}
              disabled={busy}
              onChange={(rounds) => change({ rounds })}
            />
            <Stepper
              label="Ratezeit"
              unit="Sek."
              value={settings.seconds}
              {...limits.seconds}
              disabled={busy}
              onChange={(seconds) => change({ seconds })}
            />
            <ModePicker
              value={settings.musicMode}
              disabled={busy}
              onChange={(musicMode) => change({ musicMode, musicUser: musicMode === 'fest' ? me : null })}
            />
            {settings.musicMode === 'fest' && (
              <label className="block">
                <span className="mb-2 block text-lg font-bold">Wer bedient das Musik-Handy?</span>
                <select
                  value={settings.musicUser ?? me}
                  disabled={busy}
                  onChange={(event) => change({ musicUser: event.target.value })}
                  className="h-16 w-full rounded-knopf bg-white px-4 text-xl font-bold text-kiste-dunkel"
                >
                  {players.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
        ) : (
          <section>
            <h2 className="text-xl font-extrabold">So wird gespielt</h2>
            <p className="mt-1 text-lg leading-7 text-kiste-hell">
              {settings.rounds} {settings.rounds === 1 ? 'Runde' : 'Runden'} mit je {settings.seconds} Sekunden Ratezeit. {djHint(settings, players.length)}.
            </p>
          </section>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => (confirmLeave ? void run(onLeave) : setConfirmLeave(true))}
          className="min-h-12 w-full rounded-knopf border-2 border-kiste-hell/50 px-4 font-bold text-kiste-hell"
        >
          {confirmLeave ? 'Wirklich verlassen?' : 'Raum verlassen'}
        </button>
      </div>
    </Screen>
  )
}
