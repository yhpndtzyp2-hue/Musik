import { beforeEach, describe, expect, it } from 'vitest'
import type { RoomState } from '../../src/game/types'
import { createServer, type Player, type Server } from './testServer'

let server: Server
let tablet: Player
let phone: Player
let room: string
let code: string

const years = Array.from({ length: 60 }, (_, index) => 1960 + index)
const names = ['Lea', 'Can', 'Mia', 'Jonas']
const state = (player: Player = tablet) => player.call<RoomState>('get_room_state', room)
const start = (rounds = 3, target: number | null = null, who = names) =>
  tablet.call('start_table', room, who, rounds, 45, target)

async function openTable(songYears = years) {
  server = await createServer(songYears)
  ;[tablet, phone] = [server.player(), server.player()]
  ;({ room_id: room, code } = await tablet.call<{ room_id: string; code: string }>('create_table'))
}

const secretYear = async () => {
  const { rows } = await server.db.query<{ year: number }>(
    `select s.year from private.rooms m join private.rounds r on r.room_id = m.id and r.number = m.current_round
     join private.round_secrets x on x.round_id = r.id join private.songs s on s.id = x.song_id where m.id = $1`,
    [room],
  )
  return rows[0]!.year
}

/** Spielt den laufenden Zug. Liefert den Stand nach der Auflösung. */
async function playTurn(right = true) {
  const { round, timelines } = await state()
  await phone.call('start_round', room, round!.number)
  const year = await secretYear()
  const cards = timelines![round!.turn_id!]!
  const correct = cards.filter((card) => card.year <= year).length
  await tablet.call('submit_answer', room, round!.number, right ? correct : correct === 0 ? cards.length : 0)
  return state()
}

const next = async () => tablet.call('next_round', room, (await state()).round!.number)

describe('Tisch aufbauen', () => {
  beforeEach(() => openTable())

  it('wartet auf ein Musik-Handy', async () => {
    expect((await state()).room).toMatchObject({ kind: 'tisch', status: 'lobby', music_user: null, host_id: tablet.id })
    await expect(start()).rejects.toThrow('no_music_phone')
    await phone.call('join_table', code.toLowerCase())
    expect((await state()).room.music_user).toBe(phone.id)
    await start()
    expect((await state()).room.status).toBe('playing')
  })

  it('unterscheidet Tisch und normale Räume', async () => {
    await expect(phone.call('join_room', code, 'Lea')).rejects.toThrow('is_table')
    await expect(tablet.call('join_table', code)).rejects.toThrow('same_device')
    const other = await phone.call<{ code: string }>('create_room', 'Mia', 'wechsel')
    await expect(tablet.call('join_table', other.code)).rejects.toThrow('not_a_table')
    await expect(tablet.call('join_table', 'AAAA')).rejects.toThrow('room_not_found')
    await expect(tablet.call('start_game', room)).rejects.toThrow('invalid_settings')
    await expect(tablet.call('update_settings', room, 5, 30, 'wechsel')).rejects.toThrow('invalid_settings')
  })

  it('prüft Namen, Anzahl und Einstellungen', async () => {
    await phone.call('join_table', code)
    await expect(start(3, null, ['Lea'])).rejects.toThrow('invalid_settings')
    await expect(start(3, null, Array.from({ length: 9 }, (_, index) => `Person ${index}`))).rejects.toThrow('invalid_settings')
    await expect(start(3, null, ['Lea', ' lea '])).rejects.toThrow('name_taken')
    await expect(start(3, null, ['Lea', ' '])).rejects.toThrow('invalid_name')
    await expect(start(0)).rejects.toThrow('invalid_settings')
    await expect(start(3, 2)).rejects.toThrow('invalid_settings')
    await expect(phone.call('start_table', room, names, 3, 45, null)).rejects.toThrow('host_only')
    expect((await state()).room.status).toBe('lobby')
    await expect(start(60)).rejects.toThrow('not_enough_songs')
  })
})

describe('Spiel am Tisch', () => {
  beforeEach(async () => {
    await openTable()
    await phone.call('join_table', code)
  })

  it('gibt jedem Platz eine offene Startkarte, Geräte haben keinen Platz', async () => {
    await start()
    const { players, timelines, round } = await state()
    const seats = players.filter((player) => player.seat !== null)
    expect(seats.map((player) => player.name)).toEqual(names)
    expect(seats.every((player) => player.in_ranking && player.online && player.cards === 1)).toBe(true)
    expect(players.filter((player) => player.seat === null).map((player) => player.in_ranking)).toEqual([false, false])
    expect(Object.values(timelines!).map((cards) => cards.length)).toEqual([1, 1, 1, 1])
    expect(round).toMatchObject({ dj_id: phone.id, status: 'waiting', song: null })
    expect(Object.keys(timelines!)).toContain(round!.turn_id)
  })

  it('geht im Uhrzeigersinn reihum und endet nach allen Runden', async () => {
    await start(2)
    const { players } = await state()
    const seat = (id: string | null) => players.find((player) => player.id === id)!.seat!
    const order: number[] = []
    for (let turn = 1; turn <= 8; turn++) {
      const { round } = await playTurn()
      order.push(seat(round!.turn_id))
      expect(round!.is_last).toBe(turn === 8)
      await next()
    }
    expect(order).toEqual(order.map((_, index) => (order[0]! + index) % 4))
    const { room: info, winners } = await state()
    expect(info.status).toBe('finished')
    expect(winners).toHaveLength(4)
  })

  it('lässt nur das Tablet einordnen, immer für die Person, die dran ist', async () => {
    await start()
    const { round } = await state()
    await expect(tablet.call('submit_answer', room, 1, 0)).rejects.toThrow('round_not_started')
    await phone.call('start_round', room, 1)
    await expect(phone.call('submit_answer', room, 1, 0)).rejects.toThrow('not_guessing')
    await expect(tablet.call('submit_answer', room, 1, 2)).rejects.toThrow('invalid_position')
    await expect(tablet.call('get_dj_song', room)).rejects.toThrow('dj_only')
    await tablet.call('submit_answer', room, 1, 0)
    const { round: closed } = await state()
    expect(closed).toMatchObject({ status: 'closed', my_position: 0 })
    expect(Object.keys(closed!.results!)).toEqual([round!.turn_id])
  })

  it('behält richtige Karten und nimmt falsche weg', async () => {
    await start()
    const right = await playTurn(true)
    expect(right.round!.results![right.round!.turn_id!]).toBe(true)
    expect(right.timelines![right.round!.turn_id!]).toHaveLength(2)
    await next()
    const wrong = await playTurn(false)
    expect(wrong.round!.results![wrong.round!.turn_id!]).toBe(false)
    expect(wrong.timelines![wrong.round!.turn_id!]).toHaveLength(1)
  })

  it('endet, sobald jemand zehn Karten hat', async () => {
    await start(1, 10, ['Lea', 'Can'])
    const first = (await state()).round!.turn_id
    let turns = 0
    for (;;) {
      const now = await state()
      if (now.room.status !== 'playing') break
      turns++
      const { round, players } = await playTurn()
      expect(round!.is_last).toBe(players.some((player) => player.cards === 10))
      await next()
    }
    expect(turns).toBe(17)
    const { winners, players } = await state()
    expect(winners).toEqual([first])
    expect(players.filter((player) => player.seat !== null).map((player) => player.cards).sort()).toEqual([10, 9].sort())
  })

  it('wertet auch aus, wenn die Zeit abläuft', async () => {
    await start()
    await phone.call('start_round', room, 1)
    await server.db.exec(`update private.rounds set ends_at = now() - interval '1 minute'`)
    expect(await tablet.call('close_round', room)).toBe(true)
    expect((await state()).round).toMatchObject({ status: 'closed', results: {}, my_position: null })
  })

  it('startet eine Revanche mit anderen Namen', async () => {
    await start(1, null, ['Lea', 'Can'])
    for (let turn = 0; turn < 2; turn++) {
      await playTurn()
      await next()
    }
    await start(1, null, ['Can', 'Mia', 'Lea'])
    const { players, room: info } = await state()
    expect(players.filter((player) => player.seat !== null).map((player) => [player.name, player.cards])).toEqual([['Can', 1], ['Mia', 1], ['Lea', 1]])
    expect(info).toMatchObject({ status: 'playing', current_round: 1 })
  })
})

describe('Geräte am Tisch', () => {
  beforeEach(async () => {
    await openTable()
    await phone.call('join_table', code)
    await start()
  })

  it('tauscht das Musik-Handy mitten im Zug', async () => {
    await phone.call('start_round', room, 1)
    const other = server.player()
    await other.call('join_table', code)
    await expect(state(phone)).rejects.toThrow('not_a_member')
    expect(await other.call('get_dj_song', room)).toHaveProperty('spotify')
    await other.call('replace_song', room, 1)
    expect((await state()).round).toMatchObject({ status: 'waiting', dj_id: other.id })
  })

  it('wartet auf ein neues Musik-Handy, wenn es geht', async () => {
    await playTurn()
    await phone.call('leave_room', room)
    expect((await state()).room.music_user).toBeNull()
    await expect(next()).rejects.toThrow('no_music_phone')
    await phone.call('join_table', code)
    await next()
    expect((await state()).round).toMatchObject({ number: 2, dj_id: phone.id })
  })

  it('nimmt vom Tablet aus einen anderen Song, dieselbe Person bleibt dran', async () => {
    const before = await secretYear()
    const { round } = await state()
    await tablet.call('skip_round', room, 1)
    expect(await secretYear()).not.toBe(before)
    expect((await state()).round).toMatchObject({ number: 1, turn_id: round!.turn_id, status: 'waiting' })
  })

  it('gibt den Tisch nie an das Musik-Handy ab', async () => {
    await server.db.exec(`update private.players set last_seen = now() - interval '5 minutes'`)
    expect(await phone.call('claim_host', room)).toBe(false)
    expect((await state()).room.host_id).toBe(tablet.id)
  })

  it('schließt den Tisch, wenn das Tablet geht', async () => {
    await tablet.call('leave_room', room)
    await expect(state(phone)).rejects.toThrow('room_not_found')
  })

  it('gibt interne Funktionen nicht frei', async () => {
    await expect(tablet.sql(`select private.timeline_of('${room}', '${tablet.id}')`)).rejects.toThrow('permission denied')
    await expect(server.player('anon').call('create_table')).rejects.toThrow('permission denied')
    await expect(server.player('anon').call('join_table', code)).rejects.toThrow('permission denied')
  })
})

describe('Pause am Tisch', () => {
  beforeEach(async () => {
    await openTable()
    await phone.call('join_table', code)
    await start()
  })

  it('geht am Tablet und am Musik-Handy', async () => {
    await phone.call('start_round', room, 1)
    await phone.call('pause_game', room)
    expect((await state()).room.paused_at).not.toBeNull()
    await expect(tablet.call('submit_answer', room, 1, 0)).rejects.toThrow('paused')
    await tablet.call('resume_game', room)
    expect(await tablet.call('submit_answer', room, 1, 0)).toBe(true)
  })

  it('geht erst mit Musik-Handy wieder weiter', async () => {
    await tablet.call('pause_game', room)
    await phone.call('leave_room', room)
    await expect(tablet.call('resume_game', room)).rejects.toThrow('no_music_phone')
    await phone.call('join_table', code)
    await tablet.call('resume_game', room)
    expect((await state()).room.paused_at).toBeNull()
  })
})
