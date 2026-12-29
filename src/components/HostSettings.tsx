import { useState } from 'react'
import { api } from '../game/api'
import { chosenCategories, djHint } from '../game/settings'
import { limits, type RoomState, type Settings } from '../game/types'
import { EndingPicker } from './EndingPicker'
import { ModePicker } from './ModePicker'
import { MusicPicker } from './MusicPicker'
import { Stepper } from './Stepper'

interface Props {
  state: RoomState
  busy: boolean
  run: (action: () => Promise<unknown>) => Promise<void>
}

export function settingsOf({ room, categories }: RoomState): Settings {
  return {
    rounds: room.rounds_total,
    target: room.target_cards,
    seconds: room.guess_seconds,
    categories: chosenCategories(categories),
    musicMode: room.music_mode,
    musicUser: room.music_user,
  }
}

export function HostSettings({ state, busy, run }: Props) {
  const { room, players, me } = state
  // Zeigt eine Änderung sofort an, bis der Server sie bestätigt hat.
  const [pending, setPending] = useState<Settings>()
  const settings = pending ?? settingsOf(state)

  const change = (part: Partial<Settings>) => {
    const next = { ...settings, ...part }
    setPending(next)
    void run(() => api.updateSettings(room.id, next)).finally(() => setPending(undefined))
  }

  return (
    <section className="space-y-5">
      <h2 className="text-xl font-extrabold">Einstellungen</h2>
      <MusicPicker categories={state.categories} value={settings.categories} disabled={busy} onChange={(categories) => change({ categories })} />
      <EndingPicker value={settings} hint={djHint(settings, players.length)} disabled={busy} onChange={change} />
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
  )
}
