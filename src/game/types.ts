/** Antwort von get_room_state. Muss zur gleichnamigen Funktion in supabase/migrations passen. */
export type MusicMode = 'wechsel' | 'fest'
export type RoomStatus = 'lobby' | 'playing' | 'finished'
/** „handys“: jeder am eigenen Handy, „tisch“: alle an einem Tablet, ein Handy spielt die Musik. */
export type RoomKind = 'handys' | 'tisch'

export interface RoomInfo {
  id: string
  code: string
  kind: RoomKind
  status: RoomStatus
  host_id: string
  music_mode: MusicMode
  music_user: string | null
  rounds_total: number
  /** Gesetzt: Wer zuerst so viele Karten hat, gewinnt. */
  target_cards: number | null
  guess_seconds: number
  current_round: number
  /** Gesetzt: Das Spiel ist seit diesem Zeitpunkt angehalten. */
  paused_at: string | null
  paused_by: string | null
  version: number
}

export interface PlayerInfo {
  id: string
  name: string
  color: number
  /** Platz am Spieltisch, im Uhrzeigersinn. Geräte und Handy-Spieler haben keinen. */
  seat: number | null
  online: boolean
  in_ranking: boolean
  cards: number
  answered: boolean
  active: boolean
}

export interface RoundInfo {
  number: number
  dj_id: string
  /** Am Tisch: wer gerade einordnet. */
  turn_id: string | null
  status: 'waiting' | 'guessing' | 'closed'
  started_at: string | null
  ends_at: string | null
  /** Ausgewertet, und danach ist das Spiel entschieden. */
  is_last: boolean
  my_position: number | null
  song: { year: number; title: string; artist: string } | null
  results: Record<string, boolean> | null
}

export interface Card {
  year: number
  title: string
  artist: string
  round: number
}

/** Eine Musikrichtung zur Auswahl. Welche es gibt, steht in der Datenbank. */
export interface Category {
  id: string
  title: string
  /** So viele Songs gehören dazu, und aus diesen Jahren sind sie. */
  songs: number
  from: number
  to: number
  /** Für diesen Raum ausgewählt. */
  chosen: boolean
}

export interface RoomState {
  server_time: string
  me: string
  room: RoomInfo
  /** Nur vor und nach dem Spiel. */
  categories: Category[] | null
  players: PlayerInfo[]
  winners: string[] | null
  timeline: Card[]
  /** Nur am Tisch: die Reihen aller Plätze. */
  timelines: Record<string, Card[]> | null
  round: RoundInfo | null
}

/** Spielende: feste Rundenzahl oder ein Kartenziel. */
export interface Ending {
  rounds: number
  target: number | null
}

export interface Settings extends Ending {
  seconds: number
  /** Musikrichtungen, aus denen die Songs kommen. */
  categories: string[]
  musicMode: MusicMode
  musicUser: string | null
}

/** Am Tisch gibt es kein „Wer legt auf?“, dort spielt immer das Musik-Handy. */
export type TableRules = Omit<Settings, 'musicMode' | 'musicUser'>

export const limits = {
  rounds: { min: 1, max: 60 },
  target: { min: 3, max: 30 },
  seconds: { min: 15, max: 180, step: 15 },
} as const
