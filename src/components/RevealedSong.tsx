import { sleeveColor, type SongCard } from '../game/timeline'
import { Vinyl } from './Vinyl'

/** Die Auflösung: Hülle in der Farbe des Jahrzehnts, die Platte schaut heraus. */
export function RevealedSong({ song }: { song: SongCard }) {
  const { background, ink } = sleeveColor(song.year)
  return (
    <div className="relative -mr-[22px] h-60 overflow-hidden">
      <Vinyl label={background} className="absolute top-2 -right-10 w-56" />
      <div
        style={{ background, color: ink }}
        className="absolute inset-y-0 left-0 flex w-[74%] flex-col rounded-huelle p-4 shadow-[6px_0_0_rgb(10_18_70/0.28)]"
      >
        <p className="schrift-breit text-[68px] leading-16 tracking-[-0.03em] tabular-nums">{song.year}</p>
        <p className="mt-auto line-clamp-3 text-[21px] leading-6 font-extrabold text-balance">{song.title}</p>
        <p className="mt-1 line-clamp-2 text-[17px] leading-6 font-semibold">{song.artist}</p>
      </div>
    </div>
  )
}
