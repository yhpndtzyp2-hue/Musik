import { useEffect } from 'react'
import { useAccess, useAccessWatch } from '../access/useAccess'
import { CreateGame } from '../screens/CreateGame'
import { Door } from '../screens/Door'
import { Home } from '../screens/Home'
import { HowTo } from '../screens/HowTo'
import { JoinGame } from '../screens/JoinGame'
import { LinkTest } from '../screens/LinkTest'
import { MusicConnect } from '../screens/MusicConnect'
import { NotFound } from '../screens/NotFound'
import { Owner } from '../screens/Owner'
import { PlayerTest } from '../screens/PlayerTest'
import { Room } from '../screens/Room'
import { SongCheck } from '../screens/SongCheck'
import { appName } from './name'
import { paths, roomPath, usePath } from './router'

interface Destination {
  title: string
  view: React.ComponentType
}

const screens: Record<string, Destination> = {
  [paths.home]: { title: appName, view: Home },
  [paths.create]: { title: 'Spiel erstellen', view: CreateGame },
  [paths.join]: { title: 'Spiel beitreten', view: JoinGame },
  [paths.music]: { title: 'Musik-Handy', view: MusicConnect },
  [paths.howTo]: { title: 'So geht’s', view: HowTo },
  [paths.linkTest]: { title: 'Link-Test', view: LinkTest },
  [paths.playerTest]: { title: 'Videos prüfen', view: PlayerTest },
}

/** Ohne Zugang führt jeder Weg zur Tür. Nur der Besitzer kann sich auch dann anmelden. */
function destination(path: string, isInside: boolean, isOwner: boolean): Destination {
  if (path === paths.owner) return { title: 'Zugänge', view: Owner }
  if (path === paths.songs && isOwner) return { title: 'Lieder prüfen', view: SongCheck }
  if (!isInside) return { title: appName, view: Door }
  if (path.startsWith(roomPath(''))) return { title: 'Raum', view: Room }
  return screens[path] ?? { title: 'Seite nicht gefunden', view: NotFound }
}

export function App() {
  const path = usePath()
  const { access } = useAccess()
  useAccessWatch()
  const { title, view: View } = destination(path, access?.status === 'allowed', access?.owner ?? false)

  useEffect(() => {
    document.title = title === appName ? appName : `${title} – ${appName}`
  }, [title])

  return <View />
}
