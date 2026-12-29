/** Übersetzt die kurzen Fehlerschlüssel des Servers in Sätze, mit denen man etwas anfangen kann. */
const messages: Record<string, string> = {
  room_not_found: 'Diesen Raum gibt es nicht. Prüfe den Code.',
  not_a_member: 'Du bist nicht in diesem Raum. Tritt mit dem Code bei.',
  room_full: 'Der Raum ist voll, mehr als 16 Spieler gehen nicht.',
  name_taken: 'Diesen Namen gibt es im Raum schon. Nimm einen anderen.',
  invalid_name: 'Der Name muss 1 bis 16 Zeichen haben.',
  invalid_settings: 'Diese Einstellung geht nicht.',
  host_only: 'Das darf nur der Host.',
  dj_only: 'Das darf nur der DJ dieser Runde.',
  game_running: 'Das Spiel läuft schon.',
  not_enough_players: 'Ihr müsst mindestens zu zweit sein.',
  not_enough_songs: 'Für so viele Runden reichen die Songs dieser Musik nicht. Nehmt weniger Runden oder mehr Musik dazu.',
  is_table: 'Unter diesem Code läuft ein Spieltisch.',
  not_a_table: 'Unter diesem Code läuft kein Spieltisch. Prüfe den Code auf dem Tablet.',
  same_device: 'Dieses Gerät ist schon der Spieltisch. Nimm für die Musik ein zweites.',
  no_music_phone: 'Verbinde zuerst ein Musik-Handy.',
  round_over: 'Die Runde ist schon vorbei.',
  round_not_started: 'Der DJ hat den Song noch nicht geöffnet.',
  paused: 'Das Spiel ist gerade angehalten.',
  not_guessing: 'In dieser Runde rätst du nicht mit.',
  invalid_position: 'Diese Stelle gibt es in deiner Kiste nicht.',
  no_access: 'Du hast hier keinen Zugang.',
  owner_only: 'Das darf nur der Besitzer.',
  bad_password: 'Nimm ein Passwort mit 8 bis 72 Zeichen.',
  no_password_yet: 'Es ist noch kein Passwort festgelegt.',
  too_many_tries: 'Zu viele falsche Versuche. Probier es in einer Stunde noch mal.',
  too_many_requests: 'Gerade warten schon sehr viele auf Zugang. Probier es später noch mal.',
  over_request_rate_limit: 'Aus eurem WLAN haben sich gerade sehr viele neu angemeldet. Nimm mobile Daten oder warte kurz.',
  anonymous_provider_disabled: 'Die Anmeldung ist auf dem Server noch ausgeschaltet.',
}

const offline = 'Keine Verbindung zum Server. Prüfe dein Internet und versuche es noch mal.'
const unknown = 'Das hat nicht geklappt. Versuche es noch mal.'

export class GameError extends Error {
  readonly key: string

  constructor(key: string) {
    super(messages[key] ?? (key === 'offline' ? offline : unknown))
    this.key = key
  }
}

/** Nimmt jeden Fehler an, egal ob vom Server, von der Anmeldung oder vom Netz. */
export function toGameError(error: unknown): GameError {
  if (error instanceof GameError) return error
  const { message = '', code = '', name = '' } = (error ?? {}) as { message?: string; code?: string; name?: string }
  for (const key of [message, code]) if (key in messages) return new GameError(key)
  const isNetwork = name === 'AuthRetryableFetchError' || /fetch|network|load failed|timeout/i.test(message)
  return new GameError(isNetwork ? 'offline' : 'unknown')
}
