import type { ReactNode } from 'react'
import { Link } from '../app/Link'
import { paths } from '../app/router'

interface Props {
  title: string
  intro?: ReactNode
  children: ReactNode
  /** Knöpfe, die am unteren Rand stehen bleiben. */
  actions?: ReactNode
}

/** Grundgerüst aller Unterseiten: Zurück, Überschrift, Inhalt, Knöpfe unten. */
export function Screen({ title, intro, children, actions }: Props) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="px-[22px] pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <Link
          to={paths.home}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-knopf pr-3 pl-1 font-semibold text-kiste-hell"
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="M15 5 8 12l7 7" />
          </svg>
          Zurück
        </Link>
        <h1 className="mt-2 text-[28px] leading-8 font-extrabold text-balance">{title}</h1>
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
