import { useEffect, useRef } from 'react'
import { loadYouTube, PLAYING, type Video, type YouTubePlayer } from '../audio/youtube'

interface Props {
  video: Video
  /** Die Musik läuft wirklich, Werbung davor zählt nicht. */
  onPlaying: () => void
  /** Video gesperrt, gelöscht oder YouTube nicht erreichbar. */
  onProblem: () => void
}

/**
 * Sichtbarer YouTube-Player ohne eigene Bedienelemente darüber, so wie YouTube es verlangt.
 * Für ein anderes Video wird er mit einem neuen `key` neu aufgebaut.
 */
export function YouTubeVideo({ video, onPlaying, onProblem }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const handlers = useRef({ onPlaying, onProblem })
  useEffect(() => {
    handlers.current = { onPlaying, onProblem }
  })

  useEffect(() => {
    let player: YouTubePlayer | undefined
    let timer: ReturnType<typeof setInterval> | undefined
    let stopped = false
    // YouTube ersetzt dieses Element durch den Player, deshalb gehört es nicht React.
    const slot = document.createElement('div')
    frame.current!.append(slot)

    loadYouTube()
      .then((api) => {
        if (stopped) return
        player = new api.Player(slot, {
          host: 'https://www.youtube-nocookie.com',
          videoId: video.id,
          width: '100%',
          height: '100%',
          playerVars: { start: video.start, playsinline: 1, rel: 0, hl: 'de', origin: window.location.origin },
          events: {
            onStateChange: ({ data, target }) => {
              clearInterval(timer)
              if (data !== PLAYING) return
              timer = setInterval(() => {
                if (target.getCurrentTime() <= video.start + 0.2) return
                clearInterval(timer)
                handlers.current.onPlaying()
              }, 200)
            },
            onError: () => handlers.current.onProblem(),
          },
        })
      })
      .catch(() => {
        if (!stopped) handlers.current.onProblem()
      })

    const container = frame.current!
    return () => {
      stopped = true
      clearInterval(timer)
      player?.destroy()
      container.replaceChildren()
    }
  }, [video.id, video.start])

  return <div ref={frame} className="aspect-video min-h-[200px] w-full bg-vinyl [&>iframe]:block [&>iframe]:size-full" />
}
