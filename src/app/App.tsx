import { useEffect } from 'react'
import { CreateGame } from '../screens/CreateGame'
import { Home } from '../screens/Home'
import { HowTo } from '../screens/HowTo'
import { JoinGame } from '../screens/JoinGame'
import { LinkTest } from '../screens/LinkTest'
import { MusicConnect } from '../screens/MusicConnect'
import { NotFound } from '../screens/NotFound'
import { PlayerTest } from '../screens/PlayerTest'
import { Room } from '../screens/Room'
import { appName } from './name'
import { paths, roomPath, usePath } from './router'

const screens: Record<string, { title: string; view: () => React.JSX.Element }> = {
  [paths.home]: { title: appName, view: Home },
  [paths.create]: { title: 'Spiel erstellen', view: CreateGame },
  [paths.join]: { title: 'Spiel beitreten', view: JoinGame },
  [paths.music]: { title: 'Musik-Handy', view: MusicConnect },
  [paths.howTo]: { title: 'So geht’s', view: HowTo },
  [paths.linkTest]: { title: 'Link-Test', view: LinkTest },
  [paths.playerTest]: { title: 'Videos prüfen', view: PlayerTest },
}

export function App() {
  const path = usePath()
  const { title, view: View } = path.startsWith(roomPath(''))
    ? { title: 'Raum', view: Room }
    : (screens[path] ?? { title: 'Seite nicht gefunden', view: NotFound })

  useEffect(() => {
    document.title = title === appName ? appName : `${title} – ${appName}`
  }, [title])

  return <View />
}
