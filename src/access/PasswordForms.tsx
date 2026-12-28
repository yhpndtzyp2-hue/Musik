import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { Field } from '../components/Field'
import { QuietButton } from '../components/LeaveButton'
import { PasswordField } from '../components/PasswordField'
import { Screen } from '../components/Screen'
import { toGameError } from '../game/errors'
import { accessApi } from './api'
import { refreshAccess } from './useAccess'

const MIN_LENGTH = 8

/** Damit das iPhone das Passwort sichern und später ausfüllen kann, braucht es auch einen Namen. */
const AccountName = () => (
  <input type="text" name="username" autoComplete="username" value="GROOVIQ Besitzer" readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
)

/** Schickt ein Formular ab und merkt sich, was schiefging. */
function useForm(action: () => Promise<string | undefined>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      const problem = await action()
      if (problem) setError(problem)
      else await refreshAccess()
    } catch (reason) {
      setError(toGameError(reason).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, clear: () => setError(undefined), submit: (event: FormEvent) => void submit(event) }
}

/** Anmeldung an einem weiteren Gerät des Besitzers. */
export function SignIn() {
  const [password, setPassword] = useState('')
  const [forgotten, setForgotten] = useState(false)
  const { busy, error, clear, submit } = useForm(async () => {
    if (!password) return 'Gib dein Passwort ein.'
    return (await accessApi.becomeOwner(password)) ? undefined : 'Das Passwort stimmt nicht.'
  })

  if (forgotten) return <SetUp intro="Dafür brauchst du einen neuen Einrichtungscode. Dein altes Passwort gilt danach nicht mehr." />

  return (
    <Screen
      title="Als Besitzer anmelden"
      intro="Danach kannst du von diesem Gerät aus entscheiden, wer rein darf."
      actions={<Button type="submit" form="anmelden" disabled={busy}>{busy ? 'Einen Moment …' : 'Anmelden'}</Button>}
    >
      <form id="anmelden" noValidate onSubmit={submit} className="space-y-7">
        <AccountName />
        <PasswordField
          label="Passwort"
          value={password}
          autoComplete="current-password"
          enterKeyHint="go"
          error={error}
          onChange={(event) => {
            setPassword(event.target.value)
            clear()
          }}
        />
        <QuietButton onClick={() => setForgotten(true)}>Passwort vergessen</QuietButton>
      </form>
    </Screen>
  )
}

/** Erste Einrichtung oder vergessenes Passwort, beides mit Einmal-Code. */
export function SetUp({ intro = 'Danach ist die Seite zu. Rein kommt nur noch, wen du erlaubst.' }: { intro?: ReactNode }) {
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, clear, submit } = useForm(async () => {
    if (!code.trim()) return 'Gib zuerst den Einrichtungscode ein.'
    if (password.length < MIN_LENGTH) return `Das Passwort braucht mindestens ${MIN_LENGTH} Zeichen.`
    return (await accessApi.setPassword(password, code)) ? undefined : 'Der Einrichtungscode ist falsch oder abgelaufen.'
  })

  return (
    <Screen
      title="Passwort festlegen"
      intro={intro}
      actions={<Button type="submit" form="festlegen" disabled={busy}>{busy ? 'Einen Moment …' : 'Passwort festlegen'}</Button>}
    >
      <form id="festlegen" noValidate onSubmit={submit} className="space-y-7">
        <Field
          label="Einrichtungscode"
          value={code}
          maxLength={12}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          className="uppercase"
          onChange={(event) => {
            setCode(event.target.value)
            clear()
          }}
        />
        <AccountName />
        <PasswordField
          label="Neues Passwort"
          value={password}
          autoComplete="new-password"
          enterKeyHint="done"
          error={error}
          onChange={(event) => {
            setPassword(event.target.value)
            clear()
          }}
        />
        <p className="text-kiste-hell">Mindestens {MIN_LENGTH} Zeichen. Gib es niemandem weiter, Gäste brauchen kein Passwort.</p>
      </form>
    </Screen>
  )
}

/** Vom Gerät des Besitzers aus geht es ohne Code. */
export function ChangePassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const { busy, error, clear, submit } = useForm(async () => {
    if (password.length < MIN_LENGTH) return `Das Passwort braucht mindestens ${MIN_LENGTH} Zeichen.`
    await accessApi.setPassword(password)
    onDone()
    return undefined
  })

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <AccountName />
      <PasswordField
        label="Neues Passwort"
        value={password}
        autoComplete="new-password"
        enterKeyHint="done"
        error={error}
        onChange={(event) => {
          setPassword(event.target.value)
          clear()
        }}
      />
      <p className="text-kiste-hell">Deine anderen Geräte musst du danach neu anmelden. Deine Gäste merken davon nichts.</p>
      <Button type="submit" disabled={busy} className="w-full">{busy ? 'Einen Moment …' : 'Passwort ändern'}</Button>
    </form>
  )
}
