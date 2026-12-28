import { useState } from 'react'
import { AccessList } from '../access/AccessList'
import { ChangePassword, SetUp, SignIn } from '../access/PasswordForms'
import { useAccess } from '../access/useAccess'
import { Link } from '../app/Link'
import { paths } from '../app/router'
import { QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { Screen } from '../components/Screen'

/** Bereich des Besitzers: anmelden oder einrichten, danach alle Zugänge verwalten. */
export function Owner() {
  const { access, offline } = useAccess()
  const [isChanging, setIsChanging] = useState(false)

  if (!access) {
    return (
      <Screen title="Besitzer">
        {offline ? <Notice>Keine Verbindung zum Server. Wir versuchen es weiter.</Notice> : <p role="status" className="text-lg">Einen Moment …</p>}
      </Screen>
    )
  }
  if (!access.owner) return access.closed ? <SignIn /> : <SetUp />

  return (
    <Screen title="Zugänge" intro="Auf die Seite kommt nur, wen du erlaubst. Jedes Gerät fragt einzeln an.">
      <div className="space-y-8">
        {offline && <Notice>Keine Verbindung. Wir versuchen es weiter.</Notice>}
        <AccessList />
        <section aria-label="Lieder">
          <h2 className="text-xl font-extrabold">Lieder</h2>
          <p className="mt-1 mb-3 text-lg leading-6 text-kiste-hell">Manche Videos sperrt YouTube bei uns. Hier findest du heraus, welche.</p>
          <Link to={paths.songs} className="flex min-h-12 items-center justify-center rounded-knopf border-2 border-kiste-hell/50 px-4 font-bold text-kiste-hell">
            Lieder prüfen
          </Link>
        </section>
        {isChanging ? <ChangePassword onDone={() => setIsChanging(false)} /> : <QuietButton onClick={() => setIsChanging(true)}>Mein Passwort ändern</QuietButton>}
      </div>
    </Screen>
  )
}
