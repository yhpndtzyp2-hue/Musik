import { useState } from 'react'
import { useAccess } from '../access/useAccess'
import { Link } from '../app/Link'
import { paths, roomPath } from '../app/router'
import { Cover } from '../components/Cover'
import { loadRoom } from '../lib/savedRoom'

const sleeves = [
  { to: paths.create, title: 'Spiel erstellen', text: 'Am eigenen Handy oder am Spieltisch', look: 'mx-3.5 bg-gelb text-gelb-tinte' },
  { to: paths.join, title: 'Spiel beitreten', text: 'Mit Code oder QR-Code', look: 'mx-2 bg-[#F7B7CE] text-[#3D0A1E]' },
  { to: paths.howTo, title: 'So geht’s', text: 'Regeln lesen und kurz üben', look: 'bg-[#F4F1FF] text-[#241A52]' },
]

export function Home() {
  const [lastRoom] = useState(loadRoom)
  const { access } = useAccess()
  const waiting = access?.waiting ?? []

  return (
    <Cover text="Hört einen Song und sortiert ihn ins richtige Jahr.">
      <nav aria-label="Hauptmenü">
        {access?.owner && (
          <SmallSleeve to={paths.owner} look="mx-[26px] bg-[#8FD6E8] text-[#06303B]">
            {waiting.length === 0 ? 'Zugänge' : waiting.length === 1 ? `${waiting[0]!.name} möchte rein` : `${waiting.length} möchten rein`}
          </SmallSleeve>
        )}
        {lastRoom && (
          <SmallSleeve to={roomPath(lastRoom.code)} look="mx-5 bg-papier text-papier-tinte">
            Zurück in Raum {lastRoom.code}
          </SmallSleeve>
        )}
        {sleeves.map(({ to, title, text, look }) => (
          <Link
            key={to}
            to={to}
            className={`block rounded-t-huelle px-5 pt-4 pb-5 shadow-huelle last:pb-[calc(env(safe-area-inset-bottom)+1.75rem)] active:brightness-95 ${look}`}
          >
            <span className="block text-[26px] leading-8 font-extrabold">{title}</span>
            <span className="block text-base font-medium">{text}</span>
          </Link>
        ))}
      </nav>
    </Cover>
  )
}

/** Schmale Hülle hinter dem Stapel, nur mit einer Zeile. */
function SmallSleeve({ to, look, children }: { to: string; look: string; children: React.ReactNode }) {
  return (
    <Link to={to} className={`block truncate rounded-t-huelle px-5 pt-3 pb-4 text-xl leading-7 font-extrabold shadow-huelle active:brightness-95 ${look}`}>
      {children}
    </Link>
  )
}
