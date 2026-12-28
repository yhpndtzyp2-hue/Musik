import type { ButtonHTMLAttributes } from 'react'

export function Button({ className = '', type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`min-h-16 min-w-0 flex-1 rounded-knopf bg-gelb px-3 text-xl font-extrabold text-gelb-tinte active:translate-y-px disabled:bg-white/15 disabled:text-white ${className}`}
      {...rest}
    />
  )
}

/** Für Zeilen in einer Liste. Die Farben kommen von außen. */
export function SmallButton({ className = '', type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`min-h-11 flex-none rounded-knopf px-3.5 font-extrabold active:translate-y-px disabled:opacity-60 ${className}`}
      {...rest}
    />
  )
}

export function ArrowButton({
  direction,
  ...rest
}: { direction: 'up' | 'down' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="flex size-16 flex-none items-center max-[359px]:w-14 justify-center rounded-knopf bg-white text-kiste-dunkel active:translate-y-px disabled:bg-kiste-hell/60"
      {...rest}
    >
      <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="4">
        <path d={direction === 'up' ? 'M6 18l8-8 8 8' : 'M6 10l8 8 8-8'} />
      </svg>
    </button>
  )
}
