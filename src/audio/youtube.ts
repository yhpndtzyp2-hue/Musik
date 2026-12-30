/** Der kleine Teil der YouTube-Player-Schnittstelle, den die App benutzt. */
export interface YouTubePlayer {
  playVideo: () => void
  pauseVideo: () => void
  getPlayerState: () => number
  loadVideoById: (video: { videoId: string; startSeconds: number }) => void
  getCurrentTime: () => number
  seekTo: (seconds: number, allowSeekAhead: boolean) => void
  getVideoData: () => { title?: string; author?: string }
  destroy: () => void
}

interface PlayerOptions {
  host: string
  videoId: string
  width: string
  height: string
  playerVars: Record<string, string | number>
  events: {
    onReady?: (event: { target: YouTubePlayer }) => void
    onStateChange?: (event: { data: number; target: YouTubePlayer }) => void
    /** Der Browser verlangt erst ein Tippen, bevor etwas spielt. */
    onAutoplayBlocked?: () => void
    onError?: (event: { data: number }) => void
  }
}

interface YouTubeApi {
  Player: new (element: HTMLElement, options: PlayerOptions) => YouTubePlayer
}

declare global {
  interface Window {
    YT?: YouTubeApi
    onYouTubeIframeAPIReady?: () => void
  }
}

/** Zustände „noch nicht gestartet“, „spielt“, „angehalten“ und „lädt gerade nach“ aus der YouTube-Schnittstelle. */
export const UNSTARTED = -1
export const PLAYING = 1
export const PAUSED = 2
export const BUFFERING = 3

/** Datensparsame Adresse, über die alle Videos im Spiel laufen. */
export const PLAYER_HOST = 'https://www.youtube-nocookie.com'

let loading: Promise<YouTubeApi> | undefined

/** Lädt den Player erst, wenn ihn jemand wirklich braucht. */
export function loadYouTube(): Promise<YouTubeApi> {
  loading ??= new Promise<YouTubeApi>((resolve, reject) => {
    if (window.YT?.Player) {
      resolve(window.YT)
      return
    }
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => {
      loading = undefined
      script.remove()
      reject(new Error('YouTube nicht erreichbar'))
    }
    document.head.append(script)
  })
  return loading
}

export interface Video {
  id: string
  /** Ab dieser Sekunde soll der Song laufen, siehe songStart. */
  start: number
}

export function parseVideo(url: string): Video | null {
  const match = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})(?:&t=(\d+)s)?$/.exec(url)
  return match ? { id: match[1]!, start: Number(match[2] ?? 0) } : null
}
