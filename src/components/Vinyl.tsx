interface Props {
  label: string
  className?: string
}

/** Schallplatte als Zeichnung, das Etikett bekommt eine eigene Farbe. */
export function Vinyl({ label, className }: Props) {
  return (
    <svg aria-hidden="true" viewBox="0 0 280 280" className={className}>
      <circle cx="140" cy="140" r="139" fill="#17151A" />
      {[124, 110, 96, 82].map((radius) => (
        <circle key={radius} cx="140" cy="140" r={radius} fill="none" stroke="#3A3640" strokeWidth="2" />
      ))}
      <circle cx="140" cy="140" r="52" fill={label} />
      <circle cx="140" cy="140" r="8" fill="#17151A" />
    </svg>
  )
}
