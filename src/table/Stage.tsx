import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { STAGE } from './layout'

export interface StageSize {
  width: number
  height: number
  scale: number
  /** Im Hochformat liegt der Tisch quer, dann ist alles um 90 Grad gedreht. */
  rotation: number
}

/** Füllt den ganzen Bildschirm und skaliert den Tisch passend, egal wie groß das Tablet ist. */
export function Stage({ children }: { children: (stage: StageSize) => ReactNode }) {
  const frame = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number }>()

  useLayoutEffect(() => {
    const element = frame.current!
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  let content: ReactNode = null
  if (size && size.width > 0 && size.height > 0) {
    const isPortrait = size.height > size.width
    const [long, short] = isPortrait ? [size.height, size.width] : [size.width, size.height]
    const scale = Math.min(long / STAGE.width, short / STAGE.height)
    const stage = { width: long / scale, height: short / scale, scale, rotation: isPortrait ? 90 : 0 }
    content = (
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          width: stage.width,
          height: stage.height,
          transform: isPortrait ? `translateX(${size.width}px) rotate(90deg) scale(${scale})` : `scale(${scale})`,
        }}
      >
        {children(stage)}
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-kiste pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
      <div ref={frame} className="relative size-full touch-none overflow-hidden select-none">
        {content}
      </div>
    </div>
  )
}
