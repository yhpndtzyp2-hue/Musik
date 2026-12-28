import { paths } from '../app/router'
import { QrCode } from '../components/QrCode'
import type { RoomState } from '../game/types'

/** Verbindet das Handy, das die Musik spielt. */
export function MusicPhoneCard({ state: { room, players } }: { state: RoomState }) {
  const phone = players.find((player) => player.id === room.music_user)
  const link = `${window.location.origin}${paths.music}?code=${room.code}`
  return (
    <section aria-label="Musik-Handy" className="flex items-center gap-4 rounded-knopf bg-kiste-dunkel p-4 text-left">
      <div className="w-30 flex-none">
        <QrCode value={link} label={`QR-Code für das Musik-Handy, Code ${room.code}`} />
      </div>
      <div className="min-w-0">
        <p className="text-xl leading-7 font-extrabold">Musik-Handy</p>
        <p role="status" className={`text-lg leading-6 font-bold ${phone?.online ? 'text-gelb' : ''}`}>
          {!phone ? 'Noch nicht verbunden' : phone.online ? 'Verbunden' : 'Antwortet gerade nicht'}
        </p>
        <p className="mt-1 leading-5 text-kiste-hell">
          Scanne den Code mit dem Handy, das die Musik spielt. Oder dort „Spiel beitreten“ und <b className="tracking-wider text-white">{room.code}</b> eintippen.
        </p>
      </div>
    </section>
  )
}
