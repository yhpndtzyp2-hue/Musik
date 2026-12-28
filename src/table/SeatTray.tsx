import type { ReactNode } from 'react'
import type { Card, PlayerInfo } from '../game/types'
import { cardWidth, type Box } from './layout'
import { Sleeve } from './Sleeve'

/** Bereich einer Person, zu ihr hin gedreht. Wandert weich, wenn die nächste dran ist. */
export function Tray({ box, name, isActive, children }: { box: Box; name: string; isActive: boolean; children: ReactNode }) {
  return (
    <section
      aria-label={`Bereich von ${name}`}
      aria-current={isActive || undefined}
      className={`absolute overflow-hidden transition-[left,top,width,height,background-color] duration-500 ease-out motion-reduce:transition-none ${isActive ? 'border-t-10 border-gelb bg-[#101d66]' : 'rounded-t-[10px] bg-kiste-dunkel'}`}
      style={{
        left: box.x - box.length / 2,
        top: box.y - box.depth / 2,
        width: box.length,
        height: box.depth,
        transform: `rotate(${box.rotation}deg)`,
      }}
    >
      {children}
    </section>
  )
}

const cardCount = (count: number) => `${count} ${count === 1 ? 'Karte' : 'Karten'}`

/** Wer gerade wartet: Jahre der Karten, Name und Stand. */
export function WaitingSeat({ player, cards, box, isNext }: { player: PlayerInfo; cards: readonly Card[]; box: Box; isNext: boolean }) {
  const isTight = box.length < 280
  const width = cardWidth(box.length - 28, cards.length, 76, 4)
  return (
    <div className="flex h-full flex-col items-center justify-between px-3.5 pt-3 pb-2.5">
      <div className="flex gap-1">
        {cards.map((card) => (
          <Sleeve key={`${card.year}-${card.title}`} card={card} width={width} height={68} />
        ))}
      </div>
      <p className="flex max-w-full items-baseline gap-2.5">
        <span className="truncate text-[26px] leading-[30px] font-extrabold">{player.name}</span>
        <span className={`flex-none text-lg font-semibold ${isNext ? 'text-gelb' : 'text-kiste-hell'}`}>
          {isNext ? 'gleich dran' : isTight ? cards.length : cardCount(cards.length)}
        </span>
      </p>
    </div>
  )
}
