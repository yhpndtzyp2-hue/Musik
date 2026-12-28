import { beforeEach, describe, expect, it } from 'vitest'
import type { Access } from '../../src/access/types'
import type { RoomState } from '../../src/game/types'
import { createServer, type Player, type Server } from './testServer'

const password = 'Plattenkiste 78'

let server: Server
let owner: Player
let friend: Player
let stranger: Player

const state = (player: Player) => player.call<Access>('access_state')
const setupCode = async () => (await server.db.query<{ code: string }>('select private.new_setup_code() as code')).rows[0]!.code
const later = (table: string, column: string, by: string) =>
  server.db.exec(`update private.${table} set ${column} = ${column} - interval '${by}'`)

/** Fragt an und wird reingelassen. */
async function letIn(player: Player, name: string) {
  await player.call('request_access', name)
  await owner.call('decide_access', [player.id], true)
}

beforeEach(async () => {
  server = await createServer(Array.from({ length: 40 }, (_, index) => 1970 + index))
  ;[owner, friend, stranger] = [server.player(), server.player(), server.player()]
})

describe('Tür einrichten', () => {
  it('steht offen, bis der Besitzer ein Passwort festlegt', async () => {
    expect(await state(server.player('anon'))).toMatchObject({ closed: false, status: 'allowed', owner: false, waiting: [] })
    await stranger.call('create_room', 'Mia', 'wechsel')
    await expect(stranger.call('become_owner', password)).rejects.toThrow('no_password_yet')
  })

  it('schließt mit dem Einmal-Code, und der gilt nur einmal', async () => {
    const code = await setupCode()
    expect(code).toMatch(/^[B-DF-HJ-NP-RTV-Z]{4}-[B-DF-HJ-NP-RTV-Z]{4}$/)
    expect(await stranger.call('set_owner_password', password, 'BBBB-BBBB')).toBe(false)
    await expect(owner.call('set_owner_password', 'zu kurz', code)).rejects.toThrow('bad_password')
    await expect(owner.call('set_owner_password', 'ü'.repeat(40), code)).rejects.toThrow('bad_password')
    // Kleinschreibung und Leerzeichen sind egal.
    expect(await owner.call('set_owner_password', password, ` ${code.toLowerCase().replace('-', ' ')} `)).toBe(true)
    expect(await state(owner)).toMatchObject({ closed: true, status: 'allowed', owner: true })
    expect(await state(stranger)).toMatchObject({ closed: true, status: 'none', owner: false })
    expect(await stranger.call('set_owner_password', 'Meins, nicht deins', code)).toBe(false)
  })

  it('nimmt keinen abgelaufenen Code', async () => {
    const code = await setupCode()
    await later('door', 'setup_until', '4 days')
    expect(await owner.call('set_owner_password', password, code)).toBe(false)
    await expect(owner.call('set_owner_password', password)).rejects.toThrow('owner_only')
    expect((await state(owner)).closed).toBe(false)
  })
})

describe('Geschlossene Tür', () => {
  beforeEach(async () => {
    await owner.call('set_owner_password', password, await setupCode())
  })

  it('weist Fremde bei jeder Funktion ab', async () => {
    const open = ['server_time', 'access_state', 'request_access', 'become_owner', 'set_owner_password']
    const samples: Record<string, string> = {
      uuid: `'${friend.id}'`, 'uuid[]': `array['${stranger.id}']::uuid[]`, text: `'wechsel'`, 'text[]': `array['Lea', 'Can']`, integer: '5', boolean: 'true',
    }
    const { rows } = await server.db.query<{ name: string; types: string[] }>(
      `select p.proname as name, array(select format_type(t, null) from unnest(p.proargtypes) t) as types
       from pg_proc p where p.pronamespace = 'public'::regnamespace`,
    )
    expect(rows.length).toBeGreaterThan(20)
    for (const { name, types } of rows.filter((row) => !open.includes(row.name))) {
      const args = types.map((type) => samples[type] ?? expect.fail(`Kein Beispiel für ${type}`)).join(', ')
      await expect(stranger.sql(`select public.${name}(${args})`), name).rejects.toThrow(/^(no_access|owner_only)$/)
      await expect(server.player('anon').sql(`select public.${name}(${args})`), name).rejects.toThrow('permission denied')
    }
  })

  it('verrät Unangemeldeten nur, dass sie zu ist', async () => {
    const visitor = server.player('anon')
    expect(await state(visitor)).toEqual({ closed: true, status: 'none', owner: false, name: null, waiting: [] })
    await expect(visitor.call('request_access', 'Mia')).rejects.toThrow('permission denied')
    await expect(visitor.call('become_owner', password)).rejects.toThrow('permission denied')
  })

  it('hält Tabellen und interne Helfer verschlossen', async () => {
    for (const query of [
      'select * from private.access', 'select * from private.door', 'select * from private.wrong_passwords',
      'select private.new_setup_code()', `select private.make_owner('${stranger.id}')`, `select private.matches('a', 'b')`,
      `select private.remove_player('${stranger.id}', '${stranger.id}')`,
    ]) {
      await expect(stranger.sql(query), query).rejects.toThrow('permission denied')
    }
  })

  it('lässt rein, wen der Besitzer erlaubt', async () => {
    await friend.call('request_access', '  Mia ')
    await stranger.call('request_access', 'Unbekannt')
    expect(await state(friend)).toMatchObject({ status: 'waiting', name: 'Mia', waiting: [] })
    expect((await state(owner)).waiting).toEqual([{ id: friend.id, name: 'Mia' }, { id: stranger.id, name: 'Unbekannt' }])
    await expect(friend.call('create_room', 'Mia', 'wechsel')).rejects.toThrow('no_access')

    await owner.call('decide_access', [friend.id], true)
    expect(await state(friend)).toMatchObject({ status: 'allowed', owner: false })
    await friend.call('create_room', 'Mia', 'wechsel')
    expect((await state(owner)).waiting).toEqual([{ id: stranger.id, name: 'Unbekannt' }])
    await expect(stranger.call('create_table')).rejects.toThrow('no_access')
  })

  it('entscheidet nur, wer Besitzer ist', async () => {
    await letIn(friend, 'Mia')
    await stranger.call('request_access', 'Unbekannt')
    await expect(friend.call('decide_access', [stranger.id], true)).rejects.toThrow('owner_only')
    await expect(friend.call('list_access')).rejects.toThrow('owner_only')
    await expect(friend.call('set_owner_password', 'Mein Passwort')).rejects.toThrow('owner_only')
    await expect(stranger.call('decide_access', [stranger.id], true)).rejects.toThrow('owner_only')
    expect((await state(stranger)).status).toBe('waiting')
  })

  it('bleibt bei einer Absage, bis der Besitzer es sich anders überlegt', async () => {
    await friend.call('request_access', 'Mia')
    await owner.call('decide_access', [friend.id], false)
    expect((await state(friend)).status).toBe('denied')
    await friend.call('request_access', 'Lea')
    expect(await state(friend)).toMatchObject({ status: 'denied', name: 'Mia' })
    await owner.call('decide_access', [friend.id], true)
    expect((await state(friend)).status).toBe('allowed')
  })

  it('erlaubt mehrere auf einmal und zeigt alle Zugänge', async () => {
    await friend.call('request_access', 'Mia')
    await stranger.call('request_access', 'Can')
    await owner.call('decide_access', [friend.id, stranger.id], true)
    await later('access', 'last_seen', '2 hours')
    await state(stranger)
    const all = await owner.call<{ name: string; status: string; owner: boolean; me: boolean }[]>('list_access')
    // Das eigene Gerät steht oben, danach wer zuletzt da war.
    expect(all.map(({ name, status, owner, me }) => [name, status, owner, me])).toEqual([
      ['Besitzer', 'allowed', true, true], ['Can', 'allowed', false, false], ['Mia', 'allowed', false, false],
    ])
  })

  it('setzt vor die Tür, wer den Zugang verliert', async () => {
    await letIn(friend, 'Mia')
    await letIn(stranger, 'Can')
    const { room_id: room, code } = await friend.call<{ room_id: string; code: string }>('create_room', 'Mia', 'wechsel')
    await stranger.call('join_room', code, 'Can')
    await stranger.sql(`select set_config('realtime.topic', 'room:${room}', false)`)
    const canListen = async (player: Player) => (await player.sql(`select private.can_listen('room:${room}') as ok`))[0]
    expect(await canListen(friend)).toEqual({ ok: true })

    await owner.call('decide_access', [friend.id], false)
    await expect(friend.call('get_room_state', room)).rejects.toThrow('no_access')
    expect(await canListen(friend)).toEqual({ ok: false })
    const { players, room: now } = await stranger.call<RoomState>('get_room_state', room)
    expect(players.map((player) => player.name)).toEqual(['Can'])
    expect(now.host_id).toBe(stranger.id)
    // Der Besitzer kann sich nicht selbst aussperren.
    await owner.call('decide_access', [owner.id, stranger.id], false)
    expect(await state(owner)).toMatchObject({ status: 'allowed', owner: true })
    expect((await server.db.query('select 1 from private.rooms')).rows).toHaveLength(0)
  })

  it('schließt den Spieltisch, wenn das Tablet den Zugang verliert', async () => {
    await letIn(friend, 'Tablet')
    await letIn(stranger, 'Handy')
    const { room_id: room, code } = await friend.call<{ room_id: string; code: string }>('create_table')
    await stranger.call('join_table', code)
    await owner.call('decide_access', [stranger.id], false)
    expect((await friend.call<RoomState>('get_room_state', room)).room.music_user).toBeNull()
    await owner.call('decide_access', [friend.id], false)
    expect((await server.db.query('select 1 from private.rooms')).rows).toHaveLength(0)
  })

  it('räumt alte Einträge weg und begrenzt offene Anfragen', async () => {
    await letIn(friend, 'Mia')
    await stranger.call('request_access', 'Unbekannt')
    await later('access', 'last_seen', '8 days')
    await server.player().call('request_access', 'Neu')
    expect((await state(stranger)).status).toBe('none')
    // Ein Besuch zählt, danach beginnt die Frist neu.
    expect((await state(friend)).status).toBe('allowed')
    await later('access', 'last_seen', '89 days')
    await server.player().call('request_access', 'Neu')
    expect((await state(friend)).status).toBe('allowed')
    await later('access', 'last_seen', '91 days')
    for (let index = 0; index < 50; index++) await server.player().call('request_access', `Nr. ${index}`)
    expect((await state(friend)).status).toBe('none')
    await expect(friend.call('request_access', 'Mia')).rejects.toThrow('too_many_requests')
  })
})

describe('Passwort des Besitzers', () => {
  beforeEach(async () => {
    await owner.call('set_owner_password', password, await setupCode())
  })

  it('macht weitere Geräte zum Gerät des Besitzers', async () => {
    const tablet = server.player()
    expect(await tablet.call('become_owner', 'falsch geraten')).toBe(false)
    expect((await state(tablet)).status).toBe('none')
    expect(await tablet.call('become_owner', password)).toBe(true)
    await friend.call('request_access', 'Mia')
    await tablet.call('decide_access', [friend.id], true)
    expect((await state(friend)).status).toBe('allowed')
  })

  it('lässt sich nicht durchprobieren', async () => {
    for (let index = 0; index < 10; index++) expect(await stranger.call('become_owner', `Versuch ${index}`)).toBe(false)
    await expect(stranger.call('become_owner', password)).rejects.toThrow('too_many_tries')
    await expect(stranger.call('set_owner_password', password, 'BBBBBBBB')).rejects.toThrow('too_many_tries')
    // Andere Geräte sind davon nicht betroffen, bis insgesamt zu viele falsch lagen.
    expect(await friend.call('become_owner', password)).toBe(true)
    await server.db.exec(`insert into private.wrong_passwords (user_id) select gen_random_uuid() from generate_series(1, 90)`)
    await expect(server.player().call('become_owner', password)).rejects.toThrow('too_many_tries')
    await later('wrong_passwords', 'tried_at', '61 minutes')
    expect(await stranger.call('become_owner', password)).toBe(true)
  })

  it('gilt nach dem Ändern überall neu', async () => {
    const tablet = server.player()
    await tablet.call('become_owner', password)
    await letIn(friend, 'Mia')
    expect(await owner.call('set_owner_password', 'Neue Kiste 1984')).toBe(true)
    expect(await state(tablet)).toMatchObject({ status: 'none', owner: false })
    expect(await state(owner)).toMatchObject({ status: 'allowed', owner: true })
    expect((await state(friend)).status).toBe('allowed')
    expect(await tablet.call('become_owner', password)).toBe(false)
    expect(await tablet.call('become_owner', 'Neue Kiste 1984')).toBe(true)
  })

  it('lässt sich mit einem neuen Einmal-Code ersetzen, wenn es vergessen ist', async () => {
    const phone = server.player()
    expect(await phone.call('set_owner_password', 'Neue Kiste 1984', await setupCode())).toBe(true)
    expect(await state(phone)).toMatchObject({ status: 'allowed', owner: true })
    expect((await state(owner)).owner).toBe(false)
  })

  it('steht nirgends im Klartext', async () => {
    const { rows } = await server.db.query<{ password_hash: string }>('select password_hash from private.door')
    expect(rows[0]!.password_hash).toMatch(/^\$2a\$10\$/)
    expect(rows[0]!.password_hash).not.toContain(password)
  })
})
