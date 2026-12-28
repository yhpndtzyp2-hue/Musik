import type { ReactNode } from 'react'

/** Hinweis oder Fehlermeldung auf Packpapier. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-knopf bg-papier p-4 leading-6 font-semibold text-papier-tinte">
      {children}
    </p>
  )
}
