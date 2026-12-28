/** Antwort von access_state. Muss zur gleichnamigen Funktion in supabase/migrations passen. */
export interface Access {
  /** Falsch, solange der Besitzer kein Passwort festgelegt hat. Dann darf jeder rein. */
  closed: boolean
  status: 'allowed' | 'waiting' | 'denied' | 'none'
  owner: boolean
  /** Name aus der Anfrage */
  name: string | null
  /** Offene Anfragen, nur für den Besitzer */
  waiting: Person[]
}

export interface Person {
  id: string
  name: string
}

/** Ein Gerät in der Übersicht des Besitzers, Antwort von list_access. */
export interface AccessEntry extends Person {
  status: 'allowed' | 'waiting' | 'denied'
  owner: boolean
  /** Das Gerät, das gerade fragt */
  me: boolean
  last_seen: string
}
