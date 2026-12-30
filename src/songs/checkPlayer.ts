import { loadYouTube, PLAYING, type Video, type YouTubePlayer } from '../audio/youtube'
import { NO_START, type Outcome } from './checkAll'

/** So lange darf ein Video brauchen, bis es spielt oder einen Fehler meldet. */
const PATIENCE = 10_000
/** Kurz warten, falls der Player zum letzten Video noch etwas nachschickt. */
const BREATH = 150

export interface CheckPlayer {
  check: (video: Video) => Promise<Outcome>
  close: () => void
}

/** Spielt Videos nacheinander im selben Player an. Stumm, denn stumm startet auch das iPhone von selbst. */
export async function openCheckPlayer(frame: HTMLElement, host: string, first: Video): Promise<CheckPlayer> {
  const api = await loadYouTube()
  const slot = document.createElement('div')
  frame.replaceChildren(slot)

  let settle: ((outcome: Outcome) => void) | undefined
  const player = await new Promise<YouTubePlayer>((resolve) => {
    new api.Player(slot, {
      host,
      videoId: first.id,
      width: '100%',
      height: '100%',
      playerVars: { mute: 1, playsinline: 1, rel: 0, hl: 'de', origin: window.location.origin },
      events: {
        onReady: ({ target }) => resolve(target),
        onStateChange: ({ data }) => data === PLAYING && settle?.(null),
        onError: ({ data }) => settle?.(data),
      },
    })
  })

  return {
    check: (video) =>
      new Promise<Outcome>((resolve) => {
        const timer = setTimeout(() => settle?.(NO_START), PATIENCE)
        settle = (outcome) => {
          settle = undefined
          clearTimeout(timer)
          setTimeout(() => resolve(outcome), BREATH)
        }
        // Zum Prüfen reicht der Anfang, auch wenn der Song im Spiel später einsetzt.
        player.loadVideoById({ videoId: video.id, startSeconds: 0 })
      }),
    close: () => {
      player.destroy()
      frame.replaceChildren()
    },
  }
}
