import { Button } from '../components/Button'
import { LeaveButton, QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { Screen } from '../components/Screen'
import { Standings } from '../components/Standings'
import { api } from '../game/api'
import { chosenCategories } from '../game/settings'
import { useAction } from '../game/useAction'
import type { RoomViewProps } from '../screens/Lobby'

const list = new Intl.ListFormat('de')

export function TableOver({ state, offline, refresh, onLeave, onEdit }: RoomViewProps & { onEdit: () => void }) {
  const { room, players, winners } = state
  const { busy, error, run } = useAction(refresh)
  const seated = players.filter((player) => player.seat !== null)
  const names = seated.filter((player) => winners?.includes(player.id)).map((player) => player.name)

  const rematch = () =>
    api.startTable(room.id, seated.map((player) => player.name), {
      rounds: room.rounds_total,
      target: room.target_cards,
      seconds: room.guess_seconds,
      categories: chosenCategories(state.categories),
    })

  return (
    <Screen
      back={false}
      eyebrow="Spiel vorbei"
      title={names.length > 1 ? `Gleichstand: ${list.format(names)}` : `${names[0] ?? 'Niemand'} gewinnt`}
      actions={<Button disabled={busy} onClick={() => void run(rematch)}>Revanche</Button>}
    >
      <div className="space-y-8">
        {offline && <Notice>Keine Verbindung. Wir versuchen es weiter.</Notice>}
        {error && <Notice>{error}</Notice>}
        <Standings state={state} />
        <div className="space-y-2.5">
          <QuietButton onClick={onEdit}>Namen oder Regeln ändern</QuietButton>
          <LeaveButton label="Tisch schließen" confirm="Wirklich schließen?" disabled={busy} onLeave={() => void run(onLeave)} />
        </div>
      </div>
    </Screen>
  )
}
