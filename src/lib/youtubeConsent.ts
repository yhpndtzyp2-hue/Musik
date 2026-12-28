const KEY = 'youtube-einverstanden'

/** Erst nach dem Einverständnis wird etwas von YouTube geladen. */
export function hasYouTubeConsent(): boolean {
  try {
    return localStorage.getItem(KEY) === 'ja'
  } catch {
    return false
  }
}

export function giveYouTubeConsent(): void {
  try {
    localStorage.setItem(KEY, 'ja')
  } catch {
    // Ohne Speicher wird beim nächsten Mal wieder gefragt.
  }
}
