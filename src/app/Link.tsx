import type { AnchorHTMLAttributes, MouseEvent } from 'react'
import { navigate } from './router'

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }

/** Wechselt die Ansicht, ohne die Seite neu zu laden. */
export function Link({ to, onClick, ...rest }: Props) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    const wantsNewTab = event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0
    if (event.defaultPrevented || wantsNewTab) return
    event.preventDefault()
    navigate(to)
  }
  return <a href={to} onClick={handleClick} {...rest} />
}
