import { beforeEach, describe, expect, it } from 'vitest'
import type { RoomState } from '../../src/game/types'
import { createServer, type Player, type Server } from './testServer'

interface Item {
  id: string
  url: string
}
interface Check {
  total: number
  blocked: number
  open: Item[]
  retry: (Item & { error: number })[]
}

let server: Server
let owner: Player
let friend: Player

const years = Array.from({ length: 20 }, (_, index) => 1960 + index)
const check = () => owner.call<Check>('song_check')

beforeEach(async () => {
  server = await createServer(years)
  await server.db.exec(`
    delete from private.song_sources;
    insert into private.song_sources (song_id, service, url)
    select id, 'youtube', 'https://www.youtube.com/watch?v=' || left(md5(title), 11) from private.songs;
  `)
  ;[owner, friend] = [server.player(), server.player()]
  const { rows } = await server.db.query<{ code: string }>('select private.new_setup_code() as code')
  await owner.call('set_owner_password', 'geheim-geheim', rows[0]!.code)
  await friend.call('request_access', 'Mia')
  await owner.call('decide_access', [friend.id], true)
})

/** Eröffnet ein Spiel und liefert den DJ der ersten Runde mit seinem Song. */
async function playing() {
  const { room_id: room, code } = await owner.call<{ room_id: string; code: string }>('create_room', 'Gabriel', 'wechsel')
  await friend.call('join_room', code, 'Mia')
  await owner.call('update_settings', room, 3, 45, 'wechsel')
  await owner.call('start_game', room)
  const state = () => owner.call<RoomState>('get_room_state', room)
  const dj = (await state()).round!.dj_id === owner.id ? owner : friend
  const song = async () => (await dj.call<{ youtube: string }>('get_dj_song', room)).youtube
  return { room, state, dj, song }
}

describe('Gesperrte Videos im Spiel', () => {
  it('kommen nie wieder dran', async () => {
    const { room, dj, song, state } = await playing()
    const blocked = await song()
    await dj.call('replace_song', room, 1, 150, blocked)
    expect(await song()).not.toBe(blocked)
    expect((await state()).round!.status).toBe('waiting')
    expect(await check()).toMatchObject({ total: 20, blocked: 1 })
    const { rows } = await server.db.query('select 1 from private.playable_songs')
    expect(rows).toHaveLength(19)
  })

  it('zählen nur bei eindeutigen Fehlern als gesperrt', async () => {
    const { room, dj, song } = await playing()
    await dj.call('replace_song', room, 1)
    await dj.call('replace_song', room, 1, 5, await song())
    await dj.call('replace_song', room, 1, 0, await song())
    expect(await check()).toMatchObject({ blocked: 0 })
    const { rows } = await server.db.query('select 1 from private.song_sources where problems = 1')
    expect(rows).toHaveLength(3)
  })

  it('tauschen den Song nur einmal, auch wenn die Meldung doppelt kommt', async () => {
    const { room, dj, song } = await playing()
    const blocked = await song()
    await dj.call('replace_song', room, 1, 150, blocked)
    const next = await song()
    await dj.call('replace_song', room, 1, 150, blocked)
    expect(await song()).toBe(next)
    expect(await check()).toMatchObject({ blocked: 1 })
  })

  it('darf nur der DJ melden', async () => {
    const { room, dj, song } = await playing()
    const other = dj === owner ? friend : owner
    await expect(other.call('replace_song', room, 1, 150, await song())).rejects.toThrow('dj_only')
  })

  it('verhindern den Start, wenn zu wenige übrig sind', async () => {
    for (const item of (await check()).open.slice(0, 17)) await owner.call('report_song', item.id, item.url, 150)
    const { room_id: room, code } = await owner.call<{ room_id: string; code: string }>('create_room', 'Gabriel', 'wechsel')
    await friend.call('join_room', code, 'Mia')
    await expect(owner.call('start_game', room)).rejects.toThrow('not_enough_songs')
  })
})

describe('Prüfung durch den Besitzer', () => {
  it('ist nur für ihn da', async () => {
    const { open } = await check()
    await expect(friend.call('song_check')).rejects.toThrow('owner_only')
    await expect(friend.call('report_song', open[0]!.id, open[0]!.url, 150)).rejects.toThrow('owner_only')
    await expect(friend.call('recheck_songs', false)).rejects.toThrow('owner_only')
    for (const query of ['select * from private.song_checks', 'select * from private.playable_songs', `select private.save_check('${open[0]!.id}', 'x', 1, null)`]) {
      await expect(owner.sql(query), query).rejects.toThrow('permission denied')
    }
  })

  it('verrät weder Titel noch Jahr', async () => {
    expect(Object.keys((await check()).open[0]!)).toEqual(['id', 'url'])
  })

  it('hakt Videos ab und merkt sich gesperrte für den zweiten Versuch', async () => {
    const [first, second] = (await check()).open as [Item, Item]
    await owner.call('report_song', first.id, first.url, null)
    await owner.call('report_song', second.id, second.url, 150)
    let now = await check()
    expect(now).toMatchObject({ total: 20, blocked: 1, retry: [{ ...second, error: 150 }] })
    expect(now.open).toHaveLength(18)
    await owner.call('report_song', second.id, second.url, 150, false)
    now = await check()
    expect(now).toMatchObject({ blocked: 1, retry: [] })
  })

  it('fängt für einen Song mit neuem Video von vorn an', async () => {
    const [item] = (await check()).open as [Item]
    await owner.call('report_song', item.id, item.url, 150, false)
    await server.db.query(`update private.song_sources set url = 'https://www.youtube.com/watch?v=neuesVideo1' where song_id = $1`, [item.id])
    const now = await check()
    expect(now.blocked).toBe(0)
    expect(now.open).toContainEqual({ id: item.id, url: 'https://www.youtube.com/watch?v=neuesVideo1' })
    // Eine späte Meldung zum alten Video ändert daran nichts.
    await owner.call('report_song', item.id, item.url, 150)
    expect((await check()).blocked).toBe(0)
  })

  it('lässt sich für gesperrte oder für alle wiederholen', async () => {
    const [first, second] = (await check()).open as [Item, Item]
    await owner.call('report_song', first.id, first.url, null)
    await owner.call('report_song', second.id, second.url, 150, false)
    await owner.call('recheck_songs', true)
    expect((await check()).open.map((item) => item.id)).toContain(second.id)
    expect((await check()).open).toHaveLength(19)
    await owner.call('recheck_songs', false)
    expect((await check()).open).toHaveLength(20)
  })
})
