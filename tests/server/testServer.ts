import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

/** Nachbau der Teile, die Supabase mitbringt: Rollen, Anmeldung, Live-Nachrichten. */
const supabaseStub = `
  create role anon;
  create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  create schema realtime;
  create table realtime.messages (id bigserial primary key, topic text, extension text, event text, payload jsonb, private boolean);
  alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as
    $$ select nullif(current_setting('realtime.topic', true), '') $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
    $$ insert into realtime.messages (topic, extension, event, payload, private) values (topic, 'broadcast', event, payload, private) $$;
  grant usage on schema realtime to authenticated;
  grant select on realtime.messages to authenticated;
  grant usage on schema public to anon, authenticated;
  -- Supabase gibt neue Funktionen in "public" von sich aus frei.
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`

const migrations = join(import.meta.dirname, '../../supabase/migrations')

export interface Player {
  id: string
  call: <T = unknown>(fn: string, ...args: unknown[]) => Promise<T>
  sql: (query: string) => Promise<unknown[]>
}

export interface RoomState {
  me: string
  room: {
    code: string
    status: string
    host_id: string
    music_mode: string
    music_user: string | null
    current_round: number
    version: number
  }
  players: { id: string; name: string; cards: number; online: boolean; answered: boolean; in_ranking: boolean }[]
  winners: string[] | null
  timeline: { year: number; title: string; round: number }[]
  round: {
    number: number
    dj_id: string
    status: string
    ends_at: string | null
    my_position: number | null
    song: { year: number; title: string } | null
    results: Record<string, boolean> | null
  } | null
}

let template: Promise<PGlite> | undefined
let open: PGlite | undefined

/** Eingerichtete Datenbank als Vorlage, damit nicht jeder Test alles neu aufbaut. */
async function buildTemplate() {
  const db = new PGlite()
  await db.exec(supabaseStub)
  for (const file of readdirSync(migrations).sort()) {
    await db.exec(readFileSync(join(migrations, file), 'utf8'))
  }
  return db
}

export async function createServer(songYears: number[]) {
  template ??= buildTemplate()
  // Immer nur eine Test-Datenbank offen halten, sonst geht der Speicher aus.
  await open?.close()
  const db = (await (await template).clone()) as PGlite
  open = db
  for (const [index, year] of songYears.entries()) {
    await db.query(
      `with s as (insert into private.songs (title, artist, year) values ($1, 'Test', $2) returning id)
       insert into private.song_sources select id, 'spotify', 'https://open.spotify.com/track/' || $1 from s`,
      [`Song ${index}`, year],
    )
  }

  let count = 0
  let queue: Promise<unknown> = Promise.resolve()
  /** Führt etwas so aus, wie es ein angemeldetes Handy darf. Nacheinander, es gibt nur eine Leitung. */
  const as = <T>(role: string, id: string, run: () => Promise<T>): Promise<T> => {
    const result = queue.then(async () => {
      await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${id}', false);`)
      try {
        return await run()
      } finally {
        await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
      }
    })
    queue = result.catch(() => undefined)
    return result
  }
  const player = (role = 'authenticated'): Player => {
    const id = `00000000-0000-4000-8000-${String(++count).padStart(12, '0')}`
    return {
      id,
      call: <T>(fn: string, ...args: unknown[]) =>
        as(role, id, async () => {
          const places = args.map((_, index) => `$${index + 1}`).join(', ')
          const { rows } = await db.query<{ result: T }>(`select public.${fn}(${places}) as result`, args)
          return rows[0]!.result
        }),
      sql: (query) => as(role, id, async () => (await db.query(query)).rows),
    }
  }

  return { db, player }
}

export type Server = Awaited<ReturnType<typeof createServer>>
