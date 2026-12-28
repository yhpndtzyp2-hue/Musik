import type { ReactNode } from 'react'
import { Vinyl } from './Vinyl'
import { Wordmark } from './Wordmark'

/** Titelbild: Schriftzug und Platte, unten ein Stapel Hüllen. */
export function Cover({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex h-dvh min-h-[560px] max-w-md flex-col overflow-hidden">
      <header className="relative z-10 px-[22px] pt-[calc(env(safe-area-inset-top)+2.5rem)]">
        <h1>
          <Wordmark className="-ml-1 text-[min(66px,17vw)]" />
        </h1>
        <p className="mt-3 max-w-64 text-lg leading-6 font-medium text-kiste-hell">{text}</p>
      </header>
      <div aria-hidden="true" className="relative min-h-0 flex-1 [container-type:size]">
        <Vinyl label="#FF8A3D" className="absolute -right-10 bottom-0 w-[min(330px,145cqh)] translate-y-[38%]" />
      </div>
      <div className="relative">{children}</div>
    </div>
  )
}
