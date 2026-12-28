import { useEffect, useState } from 'react'
import { isBlocked, mayReplace, songPlays } from '../audio/blocked'
import { parseVideo } from '../audio/youtube'
import { Button } from '../components/Button'
import { LeaveButton, QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { PauseButton, pauseText, ResumeButton } from '../components/Pause'
import { Screen } from '../components/Screen'
import { YouTubeConsent } from '../components/YouTubeConsent'
import { YouTubeVideo } from '../components/YouTubeVideo'
import { api, type SongLinks } from '../game/api'
import { useAction } from '../game/useAction'
import { useRoundClock } from '../game/useRoundClock'
import { useWakeLock } from '../lib/useWakeLock'
import { hasYouTubeConsent } from '../lib/youtubeConsent'
import { Countdown } from './GuessRound'
import type { RoomViewProps } from './Lobby'

/** Das Musik-Handy am Spieltisch. Ein Player bleibt das ganze Spiel über stehen. */
export function MusicPhone({ state, offline, clockOffset, refresh, onLeave }: RoomViewProps) {
  const { room, round, players } = state
  const { busy, error, run } = useAction(refresh)
  const secondsLeft = useRoundClock(state, clockOffset, refresh)
  const [consent, setConsent] = useState(hasYouTubeConsent)
  const [song, setSong] = useState<{ version: number; links: SongLinks }>()
  const [playing, setPlaying] = useState<string>()
  const [problem, setProblem] = useState<'gesperrt' | 'tippen'>()
  useWakeLock()

  const isPlaying = room.status === 'playing'
  const isPaused = room.paused_at !== null
  const isWaiting = isPlaying && round?.status === 'waiting'

  useEffect(() => {
    if (!isPlaying) return
    let stopped = false
    api
      .djSong(room.id)
      .then((links) => !stopped && setSong({ version: room.version, links }))
      .catch(() => undefined)
    return () => {
      stopped = true
    }
  }, [room.id, room.version, isPlaying])

  const url = song?.links.youtube
  const video = url ? parseVideo(url) : null
  useEffect(() => {
    setPlaying(undefined)
    setProblem(undefined)
  }, [url])

  // Die Zeit läuft erst, wenn der Song dieser Runde wirklich spielt. Nach einem Wechsel
  // läuft kurz noch der alte weiter, deshalb müssen Song und Raumstand zusammenpassen.
  const isRightSong = song?.version === room.version && playing !== undefined && playing === url
  useEffect(() => {
    if (isWaiting && isRightSong && !isPaused && round) void run(() => api.startRound(room.id, round.number))
  }, [isWaiting, isRightSong, isPaused, run, room.id, round?.number])

  const fails = (code: number | null) => {
    if (!round || round.status === 'closed') return
    if (url && isBlocked(code) && mayReplace()) void run(() => api.replaceSong(room.id, round.number, code, url))
    else setProblem('gesperrt')
  }

  const name = players.find((player) => player.id === round?.turn_id)?.name ?? ''
  const isFirst = round?.number === 1
  const title = !isPlaying ? 'Musik-Handy' : isPaused ? 'Pause' : round?.status === 'closed' ? 'Aufgelöst' : `Song für ${name}`
  const intro = !isPlaying
    ? room.status === 'finished'
      ? 'Spiel vorbei. Eine Revanche startet ihr auf dem Tablet.'
      : 'Verbunden mit dem Spieltisch. Mach die Musik laut oder verbinde eine Box. Los geht es auf dem Tablet.'
    : isPaused
      ? pauseText(state, secondsLeft)
      : isWaiting
        ? isFirst
          ? 'Tippe im Video auf Play. Danach sollten die nächsten Songs von selbst starten.'
          : 'Der Song startet gleich. Wenn nicht, tippe im Video auf Play.'
        : 'Den Rest macht ihr auf dem Tablet.'

  return (
    <Screen
      back={false}
      corner={isPlaying && <PauseButton state={state} busy={busy} run={run} />}
      title={title}
      intro={intro}
      aside={<Countdown seconds={secondsLeft} />}
      actions={
        isPaused ? (
          <ResumeButton state={state} busy={busy} run={run} />
        ) : isWaiting && consent && round ? (
          <Button disabled={busy || !video} onClick={() => void run(() => api.startRound(room.id, round.number))}>
            Musik läuft schon
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {offline && <Notice>Keine Verbindung. Wir versuchen es weiter.</Notice>}
        {error && <Notice>{error}</Notice>}
        {!consent && <YouTubeConsent onAccept={() => setConsent(true)} />}
        {video && consent && (
          <div className="-mx-[22px]">
            <YouTubeVideo
              video={video}
              paused={isPaused}
              onPlaying={() => {
                songPlays()
                setPlaying(url)
                setProblem(undefined)
              }}
              onProblem={fails}
              onBlocked={() => setProblem('tippen')}
            />
          </div>
        )}
        {isPlaying && problem === 'gesperrt' && <Notice>Dieses Video lässt sich hier nicht abspielen. Nimm einen anderen Song.</Notice>}
        {isPlaying && !isPaused && round?.status !== 'closed' && problem === 'tippen' && <Notice>Tippe im Video auf Play.</Notice>}
        {isPlaying && consent && (
          <p className="rounded-knopf bg-kiste-dunkel p-4 text-lg leading-6 font-semibold">
            Leg das Handy so hin, dass niemand draufschaut. Im Video steht der Titel.
          </p>
        )}
        <div className="space-y-2.5">
          {isPlaying && !isPaused && consent && round && round.status !== 'closed' && (
            <QuietButton disabled={busy} onClick={() => void run(() => api.replaceSong(room.id, round.number))}>
              Anderen Song nehmen
            </QuietButton>
          )}
          <LeaveButton label="Verbindung trennen" confirm="Wirklich trennen?" disabled={busy} onLeave={() => void run(onLeave)} />
        </div>
      </div>
    </Screen>
  )
}
