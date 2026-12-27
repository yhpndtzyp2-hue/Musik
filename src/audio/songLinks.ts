export type Service = 'spotify' | 'apple'

export const serviceNames: Record<Service, string> = {
  spotify: 'Spotify',
  apple: 'Apple Music',
}

/** Derselbe Song bei beiden Diensten, nur für den Link-Test. */
export const testLinks: Record<Service, string> = {
  spotify: 'https://open.spotify.com/track/04aigH9HRGebQZu1JAN6X1',
  apple: 'https://music.apple.com/de/album/take-on-me/380907762?i=380907765',
}
