import type { MusicMode } from '../game/types'
import { Choice } from './Choice'

const modes: { value: MusicMode; title: string; text: string }[] = [
  { value: 'wechsel', title: 'DJ wechselt', text: 'Jede Runde legt jemand anderes auf. Die Musik kommt aus dem Handy des DJs.' },
  { value: 'fest', title: 'Festes Musik-Handy', text: 'Ein Handy bleibt an der Box. Wer es bedient, rät nicht mit.' },
]

interface Props {
  value: MusicMode
  onChange: (mode: MusicMode) => void
  disabled?: boolean
}

export function ModePicker(props: Props) {
  return <Choice legend="Wer legt auf?" name="musik-modus" options={modes} {...props} />
}
