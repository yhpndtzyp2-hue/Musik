import { giveYouTubeConsent } from '../lib/youtubeConsent'
import { Button } from './Button'

/** YouTube verlangt den Hinweis, bevor das erste Video geladen wird. */
export function YouTubeConsent({ onAccept }: { onAccept: () => void }) {
  return (
    <section className="space-y-4 rounded-knopf bg-kiste-dunkel p-5 leading-6">
      <p>
        Die Songs kommen von YouTube. Beim Abspielen bekommt YouTube Daten von deinem Handy. Es gelten die{' '}
        <a className="underline" href="https://www.youtube.com/t/terms" target="_blank">Nutzungsbedingungen von YouTube</a> und die{' '}
        <a className="underline" href="https://policies.google.com/privacy" target="_blank">Datenschutzerklärung von Google</a>.
      </p>
      <Button
        className="w-full"
        onClick={() => {
          giveYouTubeConsent()
          onAccept()
        }}
      >
        Einverstanden
      </Button>
    </section>
  )
}
