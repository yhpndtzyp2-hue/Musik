import { useEffect, useRef, useState } from 'react'
import { loadYouTube, PLAYING, type YouTubePlayer } from '../audio/youtube'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'

interface Result {
  id: string
  title: string
  status: string
}

const ids = () => window.location.hash.slice(1).split(',').filter((id) => /^[\w-]{11}$/.test(id))
const reasons: Record<number, string> = { 2: 'Kennung falsch', 5: 'Fehler', 100: 'gibt es nicht', 101: 'gesperrt', 150: 'gesperrt', 153: 'gesperrt' }

/** Wartungsseite: prüft, ob sich Videos in der App abspielen lassen. Die Kennungen stehen hinter # im Link. */
export function PlayerTest() {
  const frame = useRef<HTMLDivElement>(null)
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState<Result[]>([])

  useEffect(() => {
    if (!running) return
    let stopped = false
    const container = frame.current!

    const check = (id: string) =>
      new Promise<Result>((resolve) => {
        const slot = document.createElement('div')
        container.replaceChildren(slot)
        let player: YouTubePlayer | undefined
        const finish = (status: string) => {
          clearTimeout(timer)
          let title = ''
          try {
            title = player?.getVideoData().title ?? ''
          } catch {
            // Ohne Player gibt es keinen Titel.
          }
          resolve({ id, title, status })
        }
        const timer = setTimeout(() => finish('startet nicht'), 9000)
        void loadYouTube().then((api) => {
          player = new api.Player(slot, {
            host: 'https://www.youtube-nocookie.com',
            videoId: id,
            width: '100%',
            height: '100%',
            playerVars: { playsinline: 1, mute: 1, autoplay: 1, origin: window.location.origin },
            events: {
              onReady: ({ target }) => target.playVideo(),
              onStateChange: ({ data }) => data === PLAYING && finish('läuft'),
              onError: ({ data }) => finish(reasons[data] ?? `Fehler ${data}`),
            },
          })
        })
      })

    void (async () => {
      for (const id of ids()) {
        if (stopped) return
        const result = await check(id)
        if (!stopped) setResults((old) => [...old, result])
      }
      if (!stopped) setRunning(false)
    })()
    return () => {
      stopped = true
      container.replaceChildren()
    }
  }, [running])

  const total = ids().length
  return (
    <Screen
      title="Videos prüfen"
      intro="Diese Seite spielt die Videos aus dem Link kurz und stumm von YouTube ab."
      actions={
        <Button
          disabled={running || total === 0}
          onClick={() => {
            setResults([])
            setRunning(true)
          }}
        >
          {total} Videos prüfen
        </Button>
      }
    >
      <div ref={frame} className="-mx-[22px] aspect-video min-h-[200px] bg-vinyl [&>iframe]:block [&>iframe]:size-full" />
      <p role="status" className="mt-4 font-bold">{results.length} von {total} geprüft</p>
      <pre className="mt-2 text-sm whitespace-pre-wrap">{results.map((r) => `${r.id} | ${r.status} | ${r.title}`).join('\n')}</pre>
    </Screen>
  )
}
