import { useCallback, useEffect, useState } from 'react'
import { parseVideo } from '../audio/youtube'
import { Button } from '../components/Button'
import { LeaveButton, QuietButton } from '../components/LeaveButton'
import { Notice } from '../components/Notice'
import { Screen } from '../components/Screen'
import { Standings } from '../components/Standings'
import { YouTubeVideo } from '../components/YouTubeVideo'
import { api, type SongLinks } from '../game/api'
import type { RoundInfo } from '../game/types'
import { useAction } from '../game/useAction'
import { giveYouTubeConsent, hasYouTubeConsent } from '../lib/youtubeConsent'
import { Countdown, NextRoundButton } from './GuessRound'
import type { RoomViewProps } from './Lobby'

type Props = RoomViewProps & { round: RoundInfo; secondsLeft: number | null }

/** Ansicht für den DJ. Er sieht Titel und Video und rät deshalb nicht mit. */
export function DjRound({ state, offline, refresh, onLeave, round, secondsLeft }: Props) {
  const { room, players } = state
  const { busy, error, run } = useAction(refresh)
  const [links, setLinks] = useState<SongLinks>()
  const [consent, setConsent] = useState(hasYouTubeConsent)
  const [problem, setProblem] = useState(false)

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
  useEffect(() => setProblem(false), [links])

  const start = useCallback(() => {
    if (isWaiting) void run(() => api.startRound(room.id, round.number))
  }, [isWaiting, run, room.id, round.number])

  const guessers = players.filter((player) => player.id !== round.dj_id && player.active)
  const answered = guessers.filter((player) => player.answered).length

  const intro = isWaiting
    ? 'Tippe im Video auf Play. Sobald die Musik läuft, beginnt die Ratezeit. Nicht verraten, was läuft!'
    : round.status === 'guessing'
      ? `${answered} von ${guessers.length} haben einsortiert`
      : 'Alle sehen jetzt die Auflösung.'

  return (
    <Screen
      back={false}
      eyebrow={`Runde ${round.number} von ${room.rounds_total}`}
      title={round.status === 'closed' ? 'Aufgelöst' : 'Du legst auf'}
      intro={intro}
      aside={<Countdown seconds={secondsLeft} />}
      actions={
        round.status === 'closed' ? (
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

        {video && !consent && (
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
                setConsent(true)
              }}
            >
              Einverstanden
            </Button>
          </section>
        )}
        {video && consent && (
          <div className="-mx-[22px]">
            <YouTubeVideo key={`${video.id}-${video.start}`} video={video} onPlaying={start} onProblem={() => setProblem(true)} />
          </div>
        )}
        {problem && round.status !== 'closed' && <Notice>Dieses Video lässt sich hier nicht abspielen. Nimm einen anderen Song.</Notice>}

        {round.status !== 'closed' && (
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
