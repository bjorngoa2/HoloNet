import { describe, expect, test } from 'bun:test'
import { ActivityWindow, parseLine } from './atlas-activity-core'

describe('atlas activity collection', () => {
  test('accepts only sanitized service log lines', () => {
    expect(parseLine('HOLO_ATLAS videos.goa.no')).toBe('video')
    expect(parseLine('HOLO_ATLAS photos.goa.no\r')).toBe('photos')
    expect(parseLine('HOLO_ATLAS games.goa.no /private')).toBeNull()
    expect(parseLine('unrelated access log')).toBeNull()
  })

  test('counts and expires requests separately by service and window', () => {
    const window = new ActivityWindow()
    window.add('video', 1_000)
    window.add('games', 10_000)
    window.add('video', 10_500)
    expect(window.counts(10, 10_500)).toEqual({ video: 2, photos: 0, games: 1 })
    expect(window.counts(10, 11_000)).toEqual({ video: 1, photos: 0, games: 1 })
    expect(window.counts(10, 20_000, 10)).toEqual({ video: 2, photos: 0, games: 1 })
    expect(window.counts(60, 61_000)).toEqual({ video: 1, photos: 0, games: 1 })
    expect(window.counts(60, 70_000)).toEqual({ video: 0, photos: 0, games: 0 })
  })
})
