import type { ReactNode } from 'react'
import { RequestBar } from '../access/RequestBar'
import { Link } from '../app/Link'
import { paths } from '../app/router'

interface Props {
  title: string
  /** Kleine Zeile über der Überschrift, zum Beispiel die Runde. */
  eyebrow?: string
  /** Rechts neben der Überschrift, zum Beispiel die Restzeit. */
  aside?: ReactNode
  /** Oben rechts, zum Beispiel der Pause-Knopf. */
  corner?: ReactNode
  /** Wohin „Zurück“ führt. Im Spiel gibt es keins, damit niemand aus Versehen hinausfällt. */
  back?: string | false
  intro?: ReactNode
  children: ReactNode
  /** Knöpfe, die am unteren Rand stehen bleiben. */
  actions?: ReactNode
}

/** Grundgerüst aller Unterseiten: Zurück, Überschrift, Inhalt, Knöpfe unten. */
export function Screen({ title, eyebrow, aside, corner, back = paths.home, intro, children, actions }: Props) {
  const above = eyebrow && <p className="leading-6 font-semibold text-kiste-hell">{eyebrow}</p>
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <RequestBar />
      <header className="px-[22px] pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        {back && (
          <Link
            to={back}
            className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-knopf pr-3 pl-1 font-semibold text-kiste-hell"
          >
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <path d="M15 5 8 12l7 7" />
            </svg>
            Zurück
          </Link>
        )}
        {corner && (
          <div className="flex min-h-11 items-center justify-between gap-4">
            {above || <span />}
            {corner}
          </div>
        )}
        <div className="mt-2 flex items-end justify-between gap-4">
          <div className="min-w-0">
            {!corner && above}
            <h1 className="text-[28px] leading-8 font-extrabold text-balance">{title}</h1>
          </div>
          {aside}
        </div>
        {intro && <div className="mt-2 text-kiste-hell">{intro}</div>}
      </header>
      <main className="flex-1 px-[22px] pt-6 pb-8">{children}</main>
      {actions && (
        <footer className="sticky bottom-0 z-20 flex gap-2.5 bg-kiste-dunkel px-[18px] pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
          {actions}
        </footer>
      )}
    </div>
  )
}
