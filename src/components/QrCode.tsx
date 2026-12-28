import { useMemo } from 'react'
import { encode } from 'uqr'

/** QR-Code als Zeichnung, entsteht direkt auf dem Handy. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path } = useMemo(() => {
    const code = encode(value, { ecc: 'M', border: 2 })
    const path = code.data
      .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
      .join('')
    return { size: code.size, path }
  }, [value])

  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="block w-full rounded-knopf bg-white">
      <path d={path} fill="#17151A" />
    </svg>
  )
}
