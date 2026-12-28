import { useEffect, useRef } from 'react'
import { BUFFERING, loadYouTube, PLAYER_HOST, PLAYING, type Video, type YouTubePlayer } from '../audio/youtube'

interface Props {
  video: Video
  /** Angehalten: Was gerade spielt, bleibt stehen und läuft danach von selbst weiter. */
  paused: boolean
  /** Die Musik läuft wirklich, Werbung davor zählt nicht. */
  onPlaying: () => void
  /** Das Video läuft nicht. Dazu die Fehlernummer des Players, ohne Nummer ist YouTube nicht erreichbar. */
  onProblem: (error: number | null) => void
  /** Der Browser lässt das Video nicht von selbst starten. */
  onBlocked?: () => void
}

/**
 * Sichtbarer YouTube-Player ohne eigene Bedienelemente darüber, so wie YouTube es verlangt.
 * Ein anderes Video spielt im selben Player weiter: Wurde einmal auf Play getippt, darf es
 * auf dem iPhone meist von selbst starten. Mit neuem `key` entsteht ein neuer Player.
 */
export function YouTubeVideo({ video, paused, onPlaying, onProblem, onBlocked }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const ready = useRef<YouTubePlayer | null>(null)
  const current = useRef(video)
  const watch = useRef<ReturnType<typeof setInterval>>(undefined)
  /** Nach der Pause weiterspielen, denn vorher lief Musik. */
  const goesOn = useRef(false)
  const latest = useRef({ paused, onPlaying, onProblem, onBlocked })
  useEffect(() => {
    latest.current = { paused, onPlaying, onProblem, onBlocked }
  })

  useEffect(() => {
    let player: YouTubePlayer | undefined
    let stopped = false
    const first = current.current
    // YouTube ersetzt dieses Element durch den Player, deshalb gehört es nicht React.
    const slot = document.createElement('div')
    frame.current!.append(slot)

    loadYouTube()
      .then((api) => {
        if (stopped) return
        player = new api.Player(slot, {
          host: PLAYER_HOST,
          videoId: first.id,
          width: '100%',
          height: '100%',
          playerVars: { start: first.start, playsinline: 1, rel: 0, hl: 'de', origin: window.location.origin },
          events: {
            onReady: ({ target }) => {
              ready.current = target
              if (current.current !== first) play(target, current.current)
            },
            onStateChange: ({ data, target }) => {
              clearInterval(watch.current)
              if (data !== PLAYING) return
              if (latest.current.paused) {
                goesOn.current = true
                target.pauseVideo()
                return
              }
              watch.current = setInterval(() => {
                if (target.getCurrentTime() <= current.current.start + 0.2) return
                clearInterval(watch.current)
                latest.current.onPlaying()
              }, 200)
            },
            onAutoplayBlocked: () => latest.current.onBlocked?.(),
            onError: ({ data }) => latest.current.onProblem(data),
          },
        })
      })
      .catch(() => {
        if (!stopped) latest.current.onProblem(null)
      })

    const container = frame.current!
    return () => {
      stopped = true
      ready.current = null
      clearInterval(watch.current)
      player?.destroy()
      container.replaceChildren()
    }
  }, [])

  const { id, start } = video
  useEffect(() => {
    if (current.current.id === id && current.current.start === start) return
    current.current = { id, start }
    clearInterval(watch.current)
    if (ready.current) play(ready.current, current.current)
  }, [id, start])

  useEffect(() => {
    const player = ready.current
    if (!player) return
    if (paused) {
      goesOn.current ||= [PLAYING, BUFFERING].includes(player.getPlayerState())
      player.pauseVideo()
    } else if (goesOn.current) {
      goesOn.current = false
      player.playVideo()
    }
  }, [paused])

  return <div ref={frame} className="aspect-video min-h-[200px] w-full bg-vinyl [&>iframe]:block [&>iframe]:size-full" />
}

const play = (player: YouTubePlayer, { id, start }: Video) => player.loadVideoById({ videoId: id, startSeconds: start })
