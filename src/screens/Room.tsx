import { useEffect, useState } from 'react'
import { navigate, paths, usePath } from '../app/router'
import { Button } from '../components/Button'
import { Notice } from '../components/Notice'
import { PlayerList } from '../components/PlayerList'
import { Screen } from '../components/Screen'
import { api } from '../game/api'
import { useRoom } from '../game/useRoom'
import { forgetRoom, loadRoom, type SavedRoom } from '../lib/savedRoom'
import { Lobby } from './Lobby'

/** Raumansicht unter /raum/CODE. Wer nicht dabei ist, landet beim Beitritt. */
export function Room() {
  const code = usePath().split('/')[2]?.toUpperCase() ?? ''
  const [saved] = useState(loadRoom)
  const isMember = saved?.code === code

  useEffect(() => {
    if (!isMember) navigate(`${paths.join}?code=${encodeURIComponent(code)}`, { replace: true })
  }, [isMember, code])

  return isMember ? <OpenRoom saved={saved} /> : null
}

function OpenRoom({ saved }: { saved: SavedRoom }) {
  const { state, offline, gone, refresh } = useRoom(saved.id)

  useEffect(() => {
    if (gone) forgetRoom()
  }, [gone])

  if (gone) {
    return (
      <Screen title="Der Raum ist zu" actions={<Button onClick={() => navigate(paths.home)}>Zur Startseite</Button>}>
        <Notice>
          {gone.key === 'not_a_member'
            ? 'Du bist nicht mehr in diesem Raum. Mit dem Code kannst du wieder beitreten.'
            : 'Diesen Raum gibt es nicht mehr.'}
        </Notice>
      </Screen>
    )
  }

  if (!state) {
    return (
      <Screen title={`Raum ${saved.code}`}>
        {offline ? (
          <Notice>Keine Verbindung zum Server. Wir versuchen es weiter.</Notice>
        ) : (
          <p role="status" className="text-lg">Der Raum wird geladen …</p>
        )}
      </Screen>
    )
  }

  const leave = async () => {
    await api.leaveRoom(saved.id)
    forgetRoom()
    navigate(paths.home)
  }

  if (state.room.status === 'lobby') {
    return <Lobby state={state} offline={offline} refresh={refresh} onLeave={leave} />
  }

  // Entfällt, sobald die Spielansicht gebaut ist (Phase 5).
  return (
    <Screen title="Das Spiel läuft" actions={<Button onClick={() => void leave()}>Raum verlassen</Button>}>
      <div className="space-y-6">
        <Notice>Die Ansicht zum Raten wird gerade gebaut.</Notice>
        <PlayerList players={state.players} room={state.room} me={state.me} />
      </div>
    </Screen>
  )
}
