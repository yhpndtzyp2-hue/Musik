import { beforeEach, describe, expect, it } from 'vitest'
import { isCorrectPosition } from '../../src/game/timeline'
import type { RoomState } from '../../src/game/types'
import { createServer, type Player, type Server } from './testServer'

let server: Server
let host: Player
let lea: Player
let sami: Player
let room: string
let code: string

const years = Array.from({ length: 30 }, (_, index) => 1960 + index * 2)
const state = (player: Player) => player.call<RoomState>('get_room_state', room)

async function openRoom(mode = 'wechsel', songYears = years) {
  server = await createServer(songYears)
  ;[host, lea, sami] = [server.player(), server.player(), server.player()]
  const created = await host.call<{ room_id: string; code: string }>('create_room', 'Gabriel', mode)
  room = created.room_id
  code = created.code
  await lea.call('join_room', code, 'Lea')
  await sami.call('join_room', code.toLowerCase(), 'Sami')
}

const everyone = () => [host, lea, sami]
const byId = (id: string) => everyone().find((player) => player.id === id)!

/** Lässt den DJ starten und liefert DJ und Ratende. */
async function startRound() {
  const { round } = await state(host)
  const dj = byId(round!.dj_id)
  await dj.call('start_round', room, round!.number)
  return { dj, guessers: everyone().filter((player) => player !== dj), number: round!.number }
}

const secretYear = async (number: number) => {
  const { rows } = await server.db.query<{ year: number }>(
    `select s.year from private.rounds r join private.round_secrets x on x.round_id = r.id
     join private.songs s on s.id = x.song_id where r.room_id = $1 and r.number = $2`,
    [room, number],
  )
  return rows[0]!.year
}

const expireRound = () => server.db.exec(`update private.rounds set ends_at = now() - interval '1 minute' where status = 'guessing'`)

describe('Raum', () => {
  beforeEach(() => openRoom())

  it('hat einen gut lesbaren Code und alle Spieler', async () => {
    expect(code).toMatch(/^[BCDFGHJKLMNPQRTVWXYZ]{4}$/)
    expect(new Set(code).size).toBe(4)
    const { players, room: info } = await state(lea)
    expect(players.map((player) => player.name)).toEqual(['Gabriel', 'Lea', 'Sami'])
    expect(info).toMatchObject({ status: 'lobby', host_id: host.id })
  })

  it('lehnt falsche Codes, doppelte und leere Namen ab', async () => {
    const guest = server.player()
    await expect(guest.call('join_room', 'AAAA', 'Mira')).rejects.toThrow('room_not_found')
    await expect(guest.call('join_room', code, ' lea ')).rejects.toThrow('name_taken')
    await expect(guest.call('join_room', code, '   ')).rejects.toThrow('invalid_name')
    await expect(guest.call('join_room', code, 'x'.repeat(17))).rejects.toThrow('invalid_name')
  })

  it('zählt einen zweiten Beitritt nicht doppelt', async () => {
    await lea.call('join_room', code, 'Lea')
    expect((await state(host)).players).toHaveLength(3)
  })

  it('nimmt höchstens 16 Spieler auf', async () => {
    for (let index = 4; index <= 16; index++) await server.player().call('join_room', code, `Gast ${index}`)
    await expect(server.player().call('join_room', code, 'Zu viel')).rejects.toThrow('room_full')
  })

  it('lässt nur den Host starten und einstellen', async () => {
    await expect(lea.call('start_game', room)).rejects.toThrow('host_only')
    await expect(lea.call('update_settings', room, 5, 30, 'wechsel')).rejects.toThrow('host_only')
    await expect(host.call('update_settings', room, 0, 30, 'wechsel')).rejects.toThrow('invalid_settings')
    await expect(host.call('update_settings', room, 5, 30, 'fest', server.player().id)).rejects.toThrow('invalid_settings')
    await host.call('update_settings', room, 5, 30, 'fest', sami.id)
    expect((await state(lea)).room).toMatchObject({ music_mode: 'fest', music_user: sami.id })
  })

  it('braucht mindestens zwei Spieler', async () => {
    await lea.call('leave_room', room)
    await sami.call('leave_room', room)
    await expect(host.call('start_game', room)).rejects.toThrow('not_enough_players')
  })

  it('verschwindet, wenn alle gegangen sind', async () => {
    for (const player of everyone()) await player.call('leave_room', room)
    const { rows } = await server.db.query('select 1 from private.rooms')
    expect(rows).toHaveLength(0)
  })
})

describe('Schutz vor Schummeln', () => {
  beforeEach(() => openRoom())

  it('gibt Handys keinen Zugriff auf Tabellen', async () => {
    for (const table of ['songs', 'song_sources', 'rooms', 'players', 'rounds', 'round_secrets', 'answers', 'timeline_cards', 'used_songs']) {
      await expect(lea.sql(`select * from private.${table}`)).rejects.toThrow('permission denied')
      await expect(lea.sql(`delete from private.${table}`)).rejects.toThrow('permission denied')
    }
  })

  it('gibt interne Funktionen nicht frei', async () => {
    await expect(lea.sql(`select private.draw_song('${room}')`)).rejects.toThrow('permission denied')
    await expect(lea.sql(`select private.close_if_due('${room}')`)).rejects.toThrow('permission denied')
  })

  it('verlangt eine Anmeldung', async () => {
    await expect(server.player('anon').call('create_room', 'Mira', 'wechsel')).rejects.toThrow('permission denied')
    await expect(server.player('anon').call('get_room_state', room)).rejects.toThrow('permission denied')
  })

  it('zeigt Fremden keinen Raum', async () => {
    const stranger = server.player()
    for (const [fn, ...args] of [
      ['get_room_state'], ['start_game'], ['heartbeat'], ['claim_host'], ['close_round'], ['get_dj_song'],
      ['submit_answer', 1, 0], ['next_round', 1], ['skip_round', 1], ['start_round', 1], ['leave_room'],
    ] as [string, ...number[]][]) {
      await expect(stranger.call(fn, room, ...args), fn).rejects.toThrow('not_a_member')
    }
  })

  it('verrät den Song vor der Auflösung nur dem DJ', async () => {
    await host.call('start_game', room)
    const { dj, guessers, number } = await startRound()
    expect(await dj.call('get_dj_song', room)).toHaveProperty('spotify')
    await expect(guessers[0]!.call('get_dj_song', room)).rejects.toThrow('dj_only')
    await guessers[0]!.call('submit_answer', room, number, 0)
    for (const player of everyone()) {
      const { round } = await state(player)
      expect(round).toMatchObject({ status: 'guessing', song: null, results: null })
    }
  })

  it('lässt nur Mitspieler die Live-Nachrichten ihres Raums hören', async () => {
    const listen = async (player: Player, topic: string) => {
      await server.db.exec(`select set_config('realtime.topic', '${topic}', false)`)
      return (await player.sql(`select * from realtime.messages where topic = '${topic}'`)).length
    }
    expect(await listen(lea, `room:${room}`)).toBeGreaterThan(0)
    expect(await listen(server.player(), `room:${room}`)).toBe(0)
    expect(await listen(lea, 'room:unsinn')).toBe(0)
    await expect(lea.sql(`insert into realtime.messages (topic) values ('room:${room}')`)).rejects.toThrow()
  })
})

describe('Runde', () => {
  beforeEach(async () => {
    await openRoom()
    await host.call('start_game', room)
  })

  it('gibt jedem eine andere Startkarte', async () => {
    const titles = await Promise.all(everyone().map(async (player) => (await state(player)).timeline))
    expect(titles.every((cards) => cards.length === 1 && cards[0]!.round === 0)).toBe(true)
    expect(new Set(titles.map((cards) => cards[0]!.title)).size).toBe(3)
  })

  it('wertet aus, sobald alle geantwortet haben', async () => {
    const { dj, guessers, number } = await startRound()
    const year = await secretYear(number)
    const expected: Record<string, boolean> = {}
    for (const [index, player] of guessers.entries()) {
      const cards = (await state(player)).timeline.map((card) => card.year)
      expected[player.id] = isCorrectPosition(cards, index, year)
      expect(await player.call('submit_answer', room, number, index)).toBe(true)
    }
    const { round, players } = await state(dj)
    expect(round).toMatchObject({ status: 'closed', song: { year }, results: expected })
    for (const player of players) expect(player.cards).toBe(expected[player.id] ? 2 : 1)
  })

  it('nimmt nur die erste Antwort', async () => {
    const { guessers, number } = await startRound()
    expect(await guessers[0]!.call('submit_answer', room, number, 1)).toBe(true)
    expect(await guessers[0]!.call('submit_answer', room, number, 0)).toBe(false)
    expect((await state(guessers[0]!)).round!.my_position).toBe(1)
  })

  it('lehnt unerlaubte Antworten ab', async () => {
    const { round } = await state(host)
    const early = everyone().find((player) => player.id !== round!.dj_id)!
    await expect(early.call('submit_answer', room, 1, 0)).rejects.toThrow('round_not_started')
    await expect(early.call('start_round', room, 1)).rejects.toThrow('dj_only')
    const { dj, guessers } = await startRound()
    await expect(dj.call('submit_answer', room, 1, 0)).rejects.toThrow('not_guessing')
    await expect(guessers[0]!.call('submit_answer', room, 1, 2)).rejects.toThrow('invalid_position')
    await expect(guessers[0]!.call('submit_answer', room, 1, -1)).rejects.toThrow('invalid_position')
    await expect(guessers[0]!.call('submit_answer', room, 2, 0)).rejects.toThrow('round_over')
    await expireRound()
    await expect(guessers[0]!.call('submit_answer', room, 1, 0)).rejects.toThrow('round_over')
  })

  it('beendet die Runde nach Ablauf der Zeit genau einmal', async () => {
    const { guessers, number } = await startRound()
    await guessers[0]!.call('submit_answer', room, number, 0)
    expect(await guessers[1]!.call('close_round', room)).toBe(false)
    await expireRound()
    expect(await guessers[1]!.call('close_round', room)).toBe(true)
    expect(await guessers[0]!.call('close_round', room)).toBe(false)
    expect((await state(host)).round!.status).toBe('closed')
  })

  it('beendet abgelaufene Runden auch über das Lebenszeichen', async () => {
    await startRound()
    await expireRound()
    await lea.call('heartbeat', room)
    expect((await state(host)).round!.status).toBe('closed')
  })

  it('geht nur einmal weiter, auch bei doppeltem Tippen', async () => {
    await startRound()
    await expect(host.call('next_round', room, 1)).rejects.toThrow('round_running')
    await expireRound()
    await host.call('close_round', room)
    await host.call('next_round', room, 1)
    await host.call('next_round', room, 1)
    expect((await state(host)).room.current_round).toBe(2)
  })

  it('zählt bei gleichem Jahr beide Seiten', async () => {
    const { guessers, number } = await startRound()
    const [first, second] = guessers as [Player, Player]
    await server.db.query(
      `update private.songs set year = $1 where id in
        (select song_id from private.timeline_cards where user_id = any($2))`,
      [await secretYear(number), [first.id, second.id]],
    )
    await first.call('submit_answer', room, number, 0)
    await second.call('submit_answer', room, number, 1)
    expect((await state(host)).round!.results).toEqual({ [first.id]: true, [second.id]: true })
  })
})

describe('Ganzes Spiel', () => {
  async function playToEnd() {
    const djs: string[] = []
    for (;;) {
      const { room: info, round } = await state(host)
      if (info.status !== 'playing') return djs
      const { dj, guessers, number } = await startRound()
      djs.push(dj.id)
      const year = await secretYear(number)
      for (const player of guessers.filter((each) => each !== sami || info.music_mode === 'fest')) {
        const cards = (await state(player)).timeline.map((card) => card.year)
        const position = cards.filter((each) => each <= year).length
        await player.call('submit_answer', room, number, position)
      }
      if ((await state(host)).round!.status !== 'closed') {
        await expireRound()
        await host.call('close_round', room)
      }
      await dj.call('next_round', room, round!.number)
    }
  }

  it('wechselt den DJ reihum und kürt die meisten Karten', async () => {
    await openRoom()
    await host.call('update_settings', room, 6, 30, 'wechsel')
    await host.call('start_game', room)
    const djs = await playToEnd()
    expect(djs).toEqual([host.id, lea.id, sami.id, host.id, lea.id, sami.id])
    const { players, winners, timeline } = await state(host)
    expect(Object.fromEntries(players.map((player) => [player.name, player.cards]))).toEqual({ Gabriel: 5, Lea: 5, Sami: 1 })
    expect(winners?.sort()).toEqual([host.id, lea.id].sort())
    expect(timeline.map((card) => card.year)).toEqual(timeline.map((card) => card.year).sort())
  })

  it('endet mit Kartenziel, sobald jemand genug Karten hat', async () => {
    await openRoom()
    await host.call('update_settings', room, 1, 30, 'wechsel', null, 4)
    expect((await state(lea)).room.target_cards).toBe(4)
    await host.call('start_game', room)
    expect(await playToEnd()).toHaveLength(4)
    const { players, winners } = await state(host)
    expect(Math.max(...players.map((player) => player.cards))).toBe(4)
    expect(winners).toEqual(players.filter((player) => player.cards === 4).map((player) => player.id))
  })

  it('lässt das feste Musik-Handy nicht mitraten und nicht gewinnen', async () => {
    await openRoom('fest')
    await host.call('update_settings', room, 3, 30, 'fest', host.id)
    await host.call('start_game', room)
    expect(await playToEnd()).toEqual([host.id, host.id, host.id])
    const { players, winners } = await state(lea)
    expect(players.find((player) => player.id === host.id)).toMatchObject({ cards: 0, in_ranking: false })
    expect(winners).not.toContain(host.id)
  })

  it('startet eine Revanche mit frischen Karten, auch wenn Songs wiederkommen müssen', async () => {
    await openRoom('wechsel', years.slice(0, 7))
    await host.call('update_settings', room, 4, 30, 'wechsel')
    for (let game = 0; game < 3; game++) {
      await host.call('start_game', room)
      expect((await state(lea)).timeline).toHaveLength(1)
      await playToEnd()
    }
  })

  it('startet nicht, wenn es zu wenige Songs gibt', async () => {
    await openRoom('wechsel', years.slice(0, 5))
    await expect(host.call('start_game', room)).rejects.toThrow('not_enough_songs')
    expect((await state(host)).room.status).toBe('lobby')
  })
})

describe('Song austauschen', () => {
  beforeEach(async () => {
    await openRoom()
    await host.call('start_game', room)
  })

  it('gibt demselben DJ einen anderen Song und verwirft Antworten', async () => {
    const { dj, guessers, number } = await startRound()
    await guessers[0]!.call('submit_answer', room, number, 0)
    const before = await dj.call('get_dj_song', room)
    await expect(guessers[0]!.call('replace_song', room, number)).rejects.toThrow('dj_only')
    await dj.call('replace_song', room, number)
    expect(await dj.call('get_dj_song', room)).not.toEqual(before)
    expect((await state(guessers[0]!)).round).toMatchObject({ status: 'waiting', dj_id: dj.id, my_position: null, ends_at: null })
  })

  it('geht nach der Auflösung nicht mehr', async () => {
    const { dj, number } = await startRound()
    await expireRound()
    await dj.call('close_round', room)
    await expect(dj.call('replace_song', room, number)).rejects.toThrow('round_over')
  })

  it('lässt genau die eingestellte Ratezeit', async () => {
    await startRound()
    const { rows } = await server.db.query<{ seconds: number }>(
      'select extract(epoch from ends_at - started_at)::int as seconds from private.rounds',
    )
    expect(rows[0]!.seconds).toBe(45)
  })

  it('nimmt nur richtige YouTube-Links an', async () => {
    const add = (url: string) =>
      server.db.query(`insert into private.song_sources select id, 'youtube', $1 from private.songs limit 1`, [url])
    await expect(add('https://www.youtube.com/watch?v=kurz')).rejects.toThrow('song_sources_check')
    await expect(add('https://evil.example/watch?v=djV11Xbc914')).rejects.toThrow('song_sources_check')
    await add('https://www.youtube.com/watch?v=djV11Xbc914&t=12s')
  })
})

describe('Wenn jemand fehlt', () => {
  beforeEach(async () => {
    await openRoom()
    await host.call('start_game', room)
  })
  const sleep = (player: Player) =>
    server.db.query(`update private.players set last_seen = now() - interval '2 minutes' where user_id = $1`, [player.id])

  it('übergibt den Host nur, wenn er wirklich weg ist', async () => {
    expect(await sami.call('claim_host', room)).toBe(false)
    await sleep(host)
    expect(await sami.call('claim_host', room)).toBe(true)
    expect((await state(sami)).room.host_id).toBe(lea.id)
  })

  it('hält den Host für anwesend, während er in der Streaming-App auflegt', async () => {
    const { dj } = await startRound()
    expect(dj).toBe(host)
    await sleep(host)
    expect(await sami.call('claim_host', room)).toBe(false)
    await expireRound()
    expect(await sami.call('claim_host', room)).toBe(true)
  })

  it('gibt eine hängende Runde an den nächsten DJ mit neuem Song', async () => {
    const before = await secretYear(1)
    await expect(lea.call('skip_round', room, 1)).rejects.toThrow('host_only')
    await host.call('skip_round', room, 1)
    const { round } = await state(host)
    expect(round).toMatchObject({ number: 1, status: 'waiting', dj_id: lea.id })
    expect(await secretYear(1)).not.toBe(before)
  })

  it('macht weiter, wenn DJ und Host den Raum verlassen', async () => {
    await host.call('leave_room', room)
    const { room: info, round, players } = await state(lea)
    expect(info).toMatchObject({ status: 'playing', host_id: lea.id })
    expect(round).toMatchObject({ number: 1, status: 'waiting' })
    expect(round!.dj_id).not.toBe(host.id)
    expect(players).toHaveLength(2)
    await sami.call('leave_room', room)
    expect((await state(lea)).room.status).toBe('finished')
  })

  it('wartet nicht auf jemanden, der gegangen ist', async () => {
    const { guessers, number } = await startRound()
    await guessers[0]!.call('submit_answer', room, number, 0)
    await guessers[1]!.call('leave_room', room)
    expect((await state(host)).round!.status).toBe('closed')
  })

  it('lässt Nachzügler ab der nächsten Runde mitspielen', async () => {
    const late = server.player()
    await late.call('join_room', code, 'Mira')
    expect((await state(late)).timeline).toHaveLength(1)
    const { guessers, number } = await startRound()
    await expect(late.call('submit_answer', room, number, 0)).rejects.toThrow('not_guessing')
    for (const player of guessers) await player.call('submit_answer', room, number, 0)
    await host.call('next_round', room, number)
    const { round } = await state(host)
    const dj = [...everyone(), late].find((player) => player.id === round!.dj_id)!
    await dj.call('start_round', room, 2)
    if (dj !== late) expect(await late.call('submit_answer', room, 2, 0)).toBe(true)
  })

  it('behält die Karten, wenn jemand zurückkommt', async () => {
    const before = (await state(lea)).timeline
    await lea.call('leave_room', room)
    await lea.call('join_room', code, 'Lea')
    expect((await state(lea)).timeline).toEqual(before)
  })
})
