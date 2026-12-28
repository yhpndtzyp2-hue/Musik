import { useEffect, useState } from 'react'

/** Fragt einmal nach, bevor man den Raum verlässt. */
interface Props {
  disabled?: boolean
  label?: string
  confirm?: string
  onLeave: () => void
}

export function LeaveButton({ disabled, label = 'Raum verlassen', confirm = 'Wirklich verlassen?', onLeave }: Props) {
  const [asking, setAsking] = useState(false)

  // Die Rückfrage verschwindet von selbst wieder, falls man sich vertippt hat.
  useEffect(() => {
    if (!asking) return
    const timer = setTimeout(() => setAsking(false), 4000)
    return () => clearTimeout(timer)
  }, [asking])

  return (
    <QuietButton disabled={disabled} onClick={() => (asking ? onLeave() : setAsking(true))}>
      {asking ? confirm : label}
    </QuietButton>
  )
}

export function QuietButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="min-h-12 w-full rounded-knopf border-2 border-kiste-hell/50 px-4 font-bold text-kiste-hell disabled:opacity-60"
      {...props}
    />
  )
}
