import { useCallback, useEffect, useState } from 'react'
import { isBlocked, mayReplace, songPlays } from '../audio/blocked'
import { parseVideo } from '../audio/youtube'
import { Button } from '../components/Button'
import { LeaveButton, QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { PauseButton, pauseText, ResumeButton } from '../components/Pause'
import { Screen } from '../components/Screen'
import { Standings } from '../components/Standings'
import { YouTubeConsent } from '../components/YouTubeConsent'
import { YouTubeVideo } from '../components/YouTubeVideo'
import { api, type SongLinks } from '../game/api'
import { roundLabel } from '../game/settings'
import type { RoundInfo } from '../game/types'
import { useAction } from '../game/useAction'
import { hasYouTubeConsent } from '../lib/youtubeConsent'
import { Countdown, NextRoundButton } from './GuessRound'
import type { RoomViewProps } from './Lobby'

type Props = RoomViewProps & { round: RoundInfo; secondsLeft: number | null }

/** Ansicht für den DJ. Er sieht Titel und Video und rät deshalb nicht mit. */
export function DjRound({ state, offline, refresh, onLeave, round, secondsLeft }: Props) {
  const { room, players } = state
  const { busy, error, run } = useAction(refresh)
  const [links, setLinks] = useState<SongLinks>()
  const [consent, setConsent] = useState(hasYouTubeConsent)
  const [problem, setProblem] = useState<'gesperrt' | 'tippen'>()
  const [wasReplaced, setWasReplaced] = useState(false)
  const isPaused = room.paused_at !== null

  // Nach „Anderer Song“ ändert sich der Raumstand, dann kommt hier der neue Link an.
  const isWaiting = round.status === 'waiting'
  useEffect(() => {
    let stopped = false
    api
      .djSong(room.id)
      .then((next) => {
        if (stopped) return
        setLinks((old) => (old?.youtube === next.youtube && old?.spotify === next.spotify ? old : next))
      })
      .catch(() => undefined)
    return () => {
      stopped = true
    }
  }, [room.id, room.version, isWaiting])

  const video = links?.youtube ? parseVideo(links.youtube) : null
  useEffect(() => setProblem(undefined), [links])

  const start = useCallback(() => {
    if (isWaiting) void run(() => api.startRound(room.id, round.number))
  }, [isWaiting, run, room.id, round.number])

  const plays = () => {
    songPlays()
    setProblem(undefined)
    start()
  }
  const fails = (code: number | null) => {
    if (round.status === 'closed') return
    if (links?.youtube && isBlocked(code) && mayReplace()) {
      setWasReplaced(true)
      void run(() => api.replaceSong(room.id, round.number, code, links.youtube))
    } else setProblem('gesperrt')
  }

  const guessers = players.filter((player) => player.id !== round.dj_id && player.active)
  const answered = guessers.filter((player) => player.answered).length

  const intro = isPaused
    ? pauseText(state, secondsLeft)
    : isWaiting
      ? 'Tippe im Video auf Play. Sobald die Musik läuft, beginnt die Ratezeit. Nicht verraten, was läuft!'
      : round.status === 'guessing'
        ? `${answered} von ${guessers.length} haben einsortiert`
        : 'Alle sehen jetzt die Auflösung.'

  return (
    <Screen
      back={false}
      eyebrow={roundLabel(room, round.number)}
      corner={<PauseButton state={state} busy={busy} run={run} />}
      title={isPaused ? 'Pause' : round.status === 'closed' ? 'Aufgelöst' : 'Du legst auf'}
      intro={intro}
      aside={<Countdown seconds={secondsLeft} />}
      actions={
        isPaused ? (
          <ResumeButton state={state} busy={busy} run={run} />
        ) : round.status === 'closed' ? (
          <NextRoundButton state={state} round={round} busy={busy} run={run} />
        ) : isWaiting && consent ? (
          <Button disabled={busy || !links} onClick={start}>
            Musik läuft schon
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {offline && <Notice>Keine Verbindung. Wir versuchen es weiter.</Notice>}
        {error && <Notice>{error}</Notice>}

        {video && !consent && <YouTubeConsent onAccept={() => setConsent(true)} />}
        {video && consent && (
          <div className="-mx-[22px]">
            <YouTubeVideo
              key={`${video.id}-${video.start}`}
              video={video}
              paused={isPaused}
              onPlaying={plays}
              onProblem={fails}
              onBlocked={() => setProblem('tippen')}
            />
          </div>
        )}
        {problem === 'gesperrt' && round.status !== 'closed' && <Notice>Dieses Video lässt sich hier nicht abspielen. Nimm einen anderen Song.</Notice>}
        {problem === 'tippen' && round.status === 'guessing' && !isPaused && <Notice>Tippe im Video auf Play, damit die Musik weiterläuft.</Notice>}
        {wasReplaced && isWaiting && !problem && !isPaused && <Notice>Das Video davor war gesperrt. Das hier ist ein anderer Song.</Notice>}

        {round.status !== 'closed' && !isPaused && (
          <div className="space-y-2.5">
            <QuietButton disabled={busy} onClick={() => void run(() => api.replaceSong(room.id, round.number))}>
              Anderen Song nehmen
            </QuietButton>
            {links?.spotify && (
              <a href={links.spotify} className="flex min-h-12 items-center justify-center rounded-knopf border-2 border-kiste-hell/50 px-4 font-bold text-kiste-hell">
                Stattdessen in Spotify öffnen
              </a>
            )}
          </div>
        )}

        {round.status === 'closed' && round.song && (
          <section>
            <p className="text-lg leading-6">
              <b>{round.song.title}</b> von {round.song.artist} ist aus dem Jahr <b>{round.song.year}</b>.
            </p>
            <div className="mt-4">
              <Standings state={state} showResults />
            </div>
          </section>
        )}
        <LeaveButton disabled={busy} onLeave={() => void run(onLeave)} />
      </div>
    </Screen>
  )
}
