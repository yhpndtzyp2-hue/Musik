import { Screen } from '../components/Screen'

export function NotFound() {
  return (
    <Screen title="Diese Seite gibt es nicht">
      <p className="text-lg leading-7">Prüfe den Link oder geh zurück zur Startseite.</p>
    </Screen>
  )
}
