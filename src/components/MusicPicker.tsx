import { toggleCategory } from '../game/settings'
import type { Category } from '../game/types'
import { ChoiceCard } from './ChoiceCard'

interface Props {
  categories: Category[] | null
  value: string[]
  disabled?: boolean
  onChange: (categories: string[]) => void
}

export function MusicPicker({ categories, value, disabled = false, onChange }: Props) {
  if (!categories) return null
  return (
    <fieldset disabled={disabled} aria-describedby="musik-hinweis" className="min-w-0">
      <legend className="text-lg font-bold">Welche Musik?</legend>
      <p id="musik-hinweis" className="mb-2.5 leading-6 text-kiste-hell">Eine Richtung oder mehrere zusammen.</p>
      <div className="space-y-2.5">
        {categories.map(({ id, title, songs, from, to }) => (
          <ChoiceCard
            key={id}
            type="checkbox"
            name="musik"
            value={id}
            title={title}
            text={`${songs} Songs von ${from} bis ${to}`}
            checked={value.includes(id)}
            onChange={() => onChange(toggleCategory(value, id))}
          />
        ))}
      </div>
    </fieldset>
  )
}
