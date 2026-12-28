import { createClient } from '@supabase/supabase-js'

/**
 * Beide Werte sind öffentlich und dürfen im Code stehen. Geschützt ist die Datenbank
 * durch ihre eigenen Regeln, nicht durch diesen Schlüssel.
 */
const url = 'https://rqeqxiddmbkzasyfgxjk.supabase.co'
const publishableKey = 'sb_publishable_7G94d4JOIvLqByJRMeSTSA_eCNCn6Kh'

export const supabase = createClient(url, publishableKey)

let signingIn: Promise<void> | undefined

/** Meldet das Handy ohne Passwort an. Die Anmeldung bleibt im Browser gespeichert. */
export function ensureSignedIn(): Promise<void> {
  signingIn ??= (async () => {
    const { data } = await supabase.auth.getSession()
    if (!data.session) {
      const { error } = await supabase.auth.signInAnonymously()
      if (error) throw error
    }
    // Nötig, damit der Server beim Live-Kanal prüfen kann, wer zuhört.
    await supabase.realtime.setAuth()
  })().finally(() => {
    signingIn = undefined
  })
  return signingIn
}
