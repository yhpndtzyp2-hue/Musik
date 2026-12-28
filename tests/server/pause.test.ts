import { beforeEach, describe, expect, it } from 'vitest'
import type { RoomState } from '../../src/game/types'
import { createServer, type Player, type Server } from './testServer'

let server: Server
let host: Player
let lea: Player
let sami: Player
let room: string

const years = Array.from({ length: 40 }, (_, index) => 1960 + index)
const state = (player: Player = host) => player.call<RoomState>('get_room_state', room)
const byId = (id: string) => [host, lea, sami].find((player) => player.id === id)!

/** Stellt die Uhr des Raums zurück, als wären so viele Sekunden vergangen. */
const pass = (seconds: number) =>
  server.db.exec(`
    update private.rounds set started_at = started_at - interval '${seconds} seconds', ends_at = ends_at - interval '${seconds} seconds';
    update private.rooms set paused_at = paused_at - interval '${seconds} seconds';
    update private.players set last_seen = last_seen - interval '${seconds} seconds';
  `)

const secondsLeft = async () => {
  const { round, server_time } = await state()
  return Math.round((Date.parse(round!.ends_at!) - Date.parse(server_time)) / 1000)
}

/** Startet ein Spiel mit drei Handys und bringt die erste Runde zum Laufen. */
async function play() {
  server = await createServer(years)
  ;[host, lea, sami] = [server.player(), server.player(), server.player()]
  const created = await host.call<{ room_id: string; code: string }>('create_room', 'Gabriel', 'wechsel')
  room = created.room_id
  await lea.call('join_room', created.code, 'Lea')
  await sami.call('join_room', created.code, 'Sami')
  await host.call('start_game', room)
  const { round } = await state()
  const dj = byId(round!.dj_id)
  await dj.call('start_round', room, round!.number)
  return { dj, guessers: [host, lea, sami].filter((player) => player !== dj), number: round!.number }
}

describe('Pause', () => {
  beforeEach(play)

  it('kann jeder im Raum einlegen und beenden, sonst niemand', async () => {
    const stranger = server.player()
    await expect(stranger.call('pause_game', room)).rejects.toThrow('not_a_member')
    await sami.call('pause_game', room)
    const { room: info } = await state()
    expect(info.paused_at).not.toBeNull()
    expect(info.paused_by).toBe(sami.id)
    await expect(stranger.call('resume_game', room)).rejects.toThrow('not_a_member')
    await lea.call('resume_game', room)
    expect((await state()).room).toMatchObject({ paused_at: null, paused_by: null })
  })

  it('hält die Zeit an und lässt danach genau den Rest übrig', async () => {
    await pass(15)
    expect(await secondsLeft()).toBe(30)
    await lea.call('pause_game', room)
    await pass(20 * 60)
    for (const player of [host, lea, sami]) {
      await player.call('heartbeat', room)
      expect(await player.call('close_round', room)).toBe(false)
    }
    expect((await state()).round!.status).toBe('guessing')
    await lea.call('resume_game', room)
    expect(await secondsLeft()).toBe(30)
    await pass(33)
    expect(await host.call('close_round', room)).toBe(true)
  })

  it('nimmt so lange nichts an und lässt nichts weiterlaufen', async () => {
    const { round } = await state()
    const guesser = [host, lea, sami].find((player) => player.id !== round!.dj_id)!
    await host.call('pause_game', room)
    await expect(guesser.call('submit_answer', room, 1, 0)).rejects.toThrow('paused')
    await host.call('resume_game', room)
    expect(await guesser.call('submit_answer', room, 1, 0)).toBe(true)
    await expireAndClose()
    await host.call('pause_game', room)
    await host.call('next_round', room, 1)
    expect((await state()).room.current_round).toBe(1)
    await host.call('resume_game', room)
    await host.call('next_round', room, 1)
    expect((await state()).room.current_round).toBe(2)
  })

  it('startet keine Runde, solange angehalten ist', async () => {
    await expireAndClose()
    await host.call('next_round', room, 1)
    const dj = byId((await state()).round!.dj_id)
    await lea.call('pause_game', room)
    await dj.call('start_round', room, 2)
    expect((await state()).round!.status).toBe('waiting')
    await lea.call('resume_game', room)
    await dj.call('start_round', room, 2)
    expect((await state()).round!.status).toBe('guessing')
  })

  it('wertet eine schon abgelaufene Runde vorher noch aus', async () => {
    await pass(60)
    await host.call('pause_game', room)
    const { room: info, round } = await state()
    expect(round!.status).toBe('closed')
    expect(info.paused_at).not.toBeNull()
  })

  it('zählt eine zweite Pause nicht doppelt', async () => {
    await host.call('pause_game', room)
    await pass(60)
    await lea.call('pause_game', room)
    expect((await state()).room.paused_by).toBe(host.id)
    await host.call('resume_game', room)
    await host.call('resume_game', room)
    expect(await secondsLeft()).toBe(45)
  })

  it('lässt dem Host seinen Platz, auch wenn sein Handy einschläft', async () => {
    // In Runde 2 legt jemand anderes auf, sonst gilt der Host schon als DJ für anwesend.
    await expireAndClose()
    await host.call('next_round', room, 1)
    const dj = byId((await state()).round!.dj_id)
    expect(dj).not.toBe(host)
    await dj.call('start_round', room, 2)
    await host.call('pause_game', room)
    await pass(10 * 60)
    expect(await dj.call('claim_host', room)).toBe(false)
    await dj.call('resume_game', room)
    expect(await dj.call('claim_host', room)).toBe(false)
    expect((await state(dj)).room.host_id).toBe(host.id)
  })

  it('endet mit einem neuen Song oder dem Spiel', async () => {
    await host.call('pause_game', room)
    await host.call('skip_round', room, 1)
    expect((await state()).room.paused_at).toBeNull()
    await host.call('pause_game', room)
    await lea.call('leave_room', room)
    await sami.call('leave_room', room)
    expect((await state()).room).toMatchObject({ status: 'finished', paused_at: null })
  })

  it('gibt es nur im laufenden Spiel', async () => {
    const other = await host.call<{ room_id: string }>('create_room', 'Gabriel', 'wechsel')
    await host.call('pause_game', other.room_id)
    expect((await host.call<RoomState>('get_room_state', other.room_id)).room.paused_at).toBeNull()
  })

  const expireAndClose = async () => {
    await pass(60)
    await host.call('close_round', room)
    expect((await state()).round!.status).toBe('closed')
  }
})
