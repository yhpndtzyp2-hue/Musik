import type { CSSProperties, HTMLAttributes, ReactNode } from 'react'
import { sleeveColor, type SongCard } from '../game/timeline'

interface Props extends HTMLAttributes<HTMLDivElement> {
  card: SongCard
  width: number
  height: number
}

/** Plattenhülle am Tisch. Wird es eng, bleibt nur das Jahr, am Ende steht es hochkant wie auf einem Plattenrücken. */
export function Sleeve({ card, width, height, style, className = '', ...rest }: Props) {
  const { background, ink } = sleeveColor(card.year)
  const box: CSSProperties = { background, color: ink, width, height, ...style }
  const hasText = width >= 104 && height > 100
  let content: ReactNode = null
  if (hasText) {
    content = (
      <>
        <span className="block font-black tabular-nums" style={{ fontSize: width * 0.275, lineHeight: 1.05 }}>{card.year}</span>
        <span className="mt-1.5 line-clamp-3 text-base leading-[19px] font-bold">{card.title}</span>
        <span className="mt-1.5 line-clamp-2 text-[15px] leading-[18px] font-medium">{card.artist}</span>
      </>
    )
  } else if (width >= 48) {
    content = <span className="font-black tabular-nums" style={{ fontSize: Math.min(26, width * 0.33) }}>{card.year}</span>
  } else if (width >= 15) {
    content = (
      <span className="font-black tabular-nums [writing-mode:vertical-rl]" style={{ fontSize: Math.min(24, width * 0.8), lineHeight: 1 }}>
        {card.year}
      </span>
    )
  }
  return (
    <div
      className={`overflow-hidden rounded-huelle ${hasText ? 'p-3' : 'flex items-center justify-center'} ${className}`}
      style={box}
      {...rest}
    >
      {content}
    </div>
  )
}
