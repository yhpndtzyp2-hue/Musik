import { expect, it } from 'vitest'
import { parseVideo } from '../src/audio/youtube'

it('liest Kennung und Startzeit aus YouTube-Links', () => {
  expect(parseVideo('https://www.youtube.com/watch?v=djV11Xbc914')).toEqual({ id: 'djV11Xbc914', start: 0 })
  expect(parseVideo('https://www.youtube.com/watch?v=djV11Xbc914&t=12s')).toEqual({ id: 'djV11Xbc914', start: 12 })
  expect(parseVideo('https://open.spotify.com/track/x')).toBeNull()
})
