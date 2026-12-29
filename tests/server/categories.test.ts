import { beforeEach, describe, expect, it } from 'vitest'
import type { RoomState } from '../../src/game/types'
import { createServer, type Player, type Server } from './testServer'

let server: Server
let host: Player
let lea: Player
let room: string

// Je zehn Songs: bunt gemischt ab 1960, Deutschrap ab 2010, Hip-Hop ab 1980
const years = [1960, 2010, 1980].flatMap((start) => Array.from({ length: 10 }, (_, index) => start + index))
const state = (player: Player = host) => player.call<RoomState>('get_room_state', room)
const chosen = async () => (await state()).categories!.filter((each) => each.chosen).map((each) => each.id)
const choose = (categories: unknown, rounds = 3) =>
  host.call('update_settings', room, rounds, 45, 'fest', host.id, null, categories)

async function songs(where = 'true') {
  const { rows } = await server.db.query<{ year: number }>(
    `select s.year from private.used_songs u join private.songs s on s.id = u.song_id where u.room_id = $1 and ${where} order by s.year`,
    [room],
  )
  return rows.map((row) => row.year)
}

const secretYear = async () => {
  const { rows } = await server.db.query<{ year: number }>(
    `select s.year from private.rounds r join private.round_secrets x on x.round_id = r.id join private.songs s on s.id = x.song_id
     where r.room_id = $1 order by r.number desc limit 1`,
    [room],
  )
  return rows[0]!.year
}

/** Tauscht den Song der laufenden Runde und liefert das Jahr des neuen. */
async function another() {
  await host.call('replace_song', room, 1)
  return secretYear()
}

beforeEach(async () => {
  server = await createServer(years)
  await server.db.exec(`
    update private.songs set categories = '{deutschrap}' where year >= 2010;
    update private.songs set categories = '{hiphop}' where year between 1980 and 1989;
  `)
  ;[host, lea] = [server.player(), server.player()]
  const created = await host.call<{ room_id: string; code: string }>('create_room', 'Gabriel', 'fest')
  room = created.room_id
  await lea.call('join_room', created.code, 'Lea')
  await host.call('update_settings', room, 3, 45, 'fest', host.id)
})

describe('Musikrichtungen zur Auswahl', () => {
  it('stehen im Raum, mit Zahl und Jahren der Songs', async () => {
    const expected = [
      { id: 'mix', title: 'Bunt gemischt', songs: 10, from: 1960, to: 1969, chosen: true },
      { id: 'deutschrap', title: 'Deutschrap', songs: 10, from: 2010, to: 2019, chosen: false },
      { id: 'hiphop', title: 'Hip-Hop und Rap auf Englisch', songs: 10, from: 1980, to: 1989, chosen: false },
    ]
    expect((await state(host)).categories).toEqual(expected)
    expect((await state(lea)).categories).toEqual(expected)
  })

  it('zählen nur, was sich spielen lässt, und fehlen ohne Songs', async () => {
    await server.db.exec(`
      update private.songs set active = false where year = 1960;
      insert into private.song_checks (song_id, url, error)
      select q.song_id, q.url, 150 from private.song_sources q join private.songs s on s.id = q.song_id where s.year = 1969;
      update private.songs set categories = '{mix,deutschrap}' where year = 1965;
      delete from private.songs where 'hiphop' = any(categories);
    `)
    expect((await state()).categories).toMatchObject([
      { id: 'mix', songs: 8, from: 1961, to: 1968 },
      { id: 'deutschrap', songs: 11, from: 1965, to: 2019 },
    ])
  })

  it('stehen während des Spiels fest', async () => {
    await host.call('start_game', room)
    expect((await state()).categories).toBeNull()
    await expect(choose(['hiphop'])).rejects.toThrow('game_running')
  })

  it('wählt nur der Host, und nur, was es gibt', async () => {
    await choose(['deutschrap', 'hiphop'])
    expect(await chosen()).toEqual(['deutschrap', 'hiphop'])
    for (const wrong of [[], ['polka'], ['mix', 'polka'], ['mix', null], ['mix', 'mix', 'mix', 'mix']]) {
      await expect(choose(wrong), JSON.stringify(wrong)).rejects.toThrow('invalid_settings')
    }
    await expect(lea.call('update_settings', room, 3, 45, 'wechsel', null, null, ['mix'])).rejects.toThrow('host_only')
    expect(await chosen()).toEqual(['deutschrap', 'hiphop'])
  })

  it('bleiben gewählt, wenn eine ältere App sie nicht mitschickt', async () => {
    await choose(['hiphop'])
    await host.call('update_settings', room, 5, 30, 'wechsel')
    expect(await chosen()).toEqual(['hiphop'])
    expect((await state()).room).toMatchObject({ rounds_total: 5, guess_seconds: 30 })
  })

  it('sind von außen nicht direkt erreichbar', async () => {
    for (const query of ['select * from private.categories', `select private.category_list('{mix}')`, `select private.are_categories('{mix}')`]) {
      await expect(host.sql(query), query).rejects.toThrow('permission denied')
    }
  })
})

describe('Songs im Spiel', () => {
  const drawAll = async (count: number) => {
    await host.call('start_game', room)
    // Startkarte und erster Song sind schon gezogen.
    for (let drawn = 2; drawn < count; drawn++) await another()
  }

  it('kommen ohne Auswahl aus der bunten Mischung', async () => {
    await drawAll(10)
    expect(await songs()).toEqual(years.slice(0, 10))
  })

  it('kommen nur aus der gewählten Richtung', async () => {
    await choose(['deutschrap'])
    await drawAll(10)
    expect(await songs()).toEqual(years.slice(10, 20))
  })

  it('kommen aus allen gewählten Richtungen', async () => {
    await choose(['deutschrap', 'hiphop'])
    await drawAll(20)
    expect(await songs()).toEqual([...years.slice(20, 30), ...years.slice(10, 20)])
  })

  it('müssen für die gewählten Runden reichen', async () => {
    await choose(['hiphop'], 9)
    await expect(host.call('start_game', room)).rejects.toThrow('not_enough_songs')
    expect((await state()).room.status).toBe('lobby')
    await choose(['hiphop', 'mix'], 9)
    await host.call('start_game', room)
    expect((await state()).room.status).toBe('playing')
  })

  it('kommen erst wieder, wenn alle dran waren, und zwar in derselben Folge', async () => {
    await choose(['deutschrap'])
    await host.call('start_game', room)
    const card = (await state(lea)).timeline[0]!.year
    const first = [await secretYear()]
    while (first.length < 9) first.push(await another())
    expect([...first, card].sort()).toEqual(years.slice(10, 20))
    const second: number[] = []
    while (second.length < 9) second.push(await another())
    expect(second).toEqual(first)
  })

  it('sind in der Revanche zuerst neue', async () => {
    await choose(['hiphop'], 1)
    for (let game = 1; game <= 5; game++) {
      await host.call('start_game', room)
      await host.call('start_round', room, 1)
      await lea.call('submit_answer', room, 1, 0)
      await host.call('next_round', room, 1)
      expect(await songs()).toHaveLength(game * 2)
    }
    await host.call('start_game', room)
    expect((await state()).room.status).toBe('playing')
  })
})

describe('Am Spieltisch', () => {
  it('gilt die Auswahl vom Tablet, auch für die Revanche', async () => {
    ;({ room_id: room } = await host.call<{ room_id: string; code: string }>('create_table'))
    const { code } = (await state()).room
    await lea.call('join_table', code)
    const start = (...categories: unknown[]) => host.call('start_table', room, ['Can', 'Mia'], 2, 45, null, ...categories)
    await expect(start(['polka'])).rejects.toThrow('invalid_settings')
    await expect(host.call('start_table', room, ['Can', 'Mia'], 6, 45, null, ['deutschrap'])).rejects.toThrow('not_enough_songs')

    await start(['deutschrap'])
    expect(await songs()).toHaveLength(3)
    expect(await songs(`not s.categories && '{deutschrap}'`)).toEqual([])
    await server.db.exec(`update private.rooms set status = 'finished'`)
    expect(await chosen()).toEqual(['deutschrap'])
    // Ohne Angabe bleibt es dabei.
    await start()
    expect(await songs(`not s.categories && '{deutschrap}'`)).toEqual([])
  })
})
