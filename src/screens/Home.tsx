import { useState } from 'react'
import { Link } from '../app/Link'
import { paths, roomPath } from '../app/router'
import { Vinyl } from '../components/Vinyl'
import { Wordmark } from '../components/Wordmark'
import { loadRoom } from '../lib/savedRoom'

const sleeves = [
  { to: paths.create, title: 'Spiel erstellen', text: 'Am eigenen Handy oder am Spieltisch', look: 'mx-3.5 bg-gelb text-gelb-tinte' },
  { to: paths.join, title: 'Spiel beitreten', text: 'Mit Code oder QR-Code', look: 'mx-2 bg-[#F7B7CE] text-[#3D0A1E]' },
  { to: paths.howTo, title: 'So geht’s', text: 'Regeln lesen und kurz üben', look: 'bg-[#F4F1FF] text-[#241A52]' },
]

export function Home() {
  const [lastRoom] = useState(loadRoom)

  return (
    <div className="mx-auto flex h-dvh min-h-[560px] max-w-md flex-col overflow-hidden">
      <header className="relative z-10 px-[22px] pt-[calc(env(safe-area-inset-top)+2.5rem)]">
        <h1>
          <Wordmark className="-ml-1 text-[min(66px,17vw)]" />
        </h1>
        <p className="mt-3 max-w-64 text-lg leading-6 font-medium text-kiste-hell">
          Hört einen Song und sortiert ihn ins richtige Jahr.
        </p>
      </header>

      <div aria-hidden="true" className="relative min-h-0 flex-1 [container-type:size]">
        <Vinyl label="#FF8A3D" className="absolute -right-10 bottom-0 w-[min(330px,145cqh)] translate-y-[38%]" />
      </div>

      <nav aria-label="Hauptmenü" className="relative">
        {lastRoom && (
          <Link
            to={roomPath(lastRoom.code)}
            className="mx-5 block rounded-t-huelle bg-papier px-5 pt-3 pb-4 text-papier-tinte shadow-huelle active:brightness-95"
          >
            <span className="block text-xl leading-7 font-extrabold">Zurück in Raum {lastRoom.code}</span>
          </Link>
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
    </div>
  )
}
