import { appName } from '../app/name'
import { Vinyl } from './Vinyl'

/** GROOVIQ, die beiden O sind Schallplatten. Die Größe folgt der Schriftgröße. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span role="img" aria-label={appName} className={`schrift-breit flex items-center leading-none tracking-[-0.03em] ${className}`}>
      <span aria-hidden="true">GR</span>
      <Vinyl label="#FFB81F" className="mx-[0.02em] h-[0.8em] w-[0.8em] flex-none" />
      <Vinyl label="#FF8A3D" className="mx-[0.02em] h-[0.8em] w-[0.8em] flex-none" />
      <span aria-hidden="true">VIQ</span>
    </span>
  )
}
