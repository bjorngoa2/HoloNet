import { describe, expect, test } from 'bun:test'
import { defaultSettings, edgeCount, heatLevel, nodeCount, parseActivity } from '../src/atlas/activity'

describe('activity mapping', () => {
  const counts = { video: 5, photos: 1, games: 0 }

  test('only heats observed request paths', () => {
    expect(nodeCount('nginx', counts)).toBe(6)
    expect(edgeCount('nginx', 'video', counts)).toBe(5)
    expect(nodeCount('storage', counts)).toBeNull()
    expect(edgeCount('clients', 'dns', counts)).toBeNull()
  })

  test('applies configurable thresholds and rejects invalid live data', () => {
    expect(heatLevel(2, defaultSettings)).toBe(1)
    expect(heatLevel(3, defaultSettings)).toBe(2)
    expect(heatLevel(6, defaultSettings)).toBe(3)
    expect(parseActivity({ windowSeconds: 30, offsetSeconds: 0, coveredSeconds: 30, observed: true, counts }, 30, 0).counts).toEqual(counts)
    expect(() => parseActivity({ windowSeconds: 10, offsetSeconds: 0, coveredSeconds: 10, observed: true, counts }, 30, 0)).toThrow()
    expect(() => parseActivity({ windowSeconds: 30, offsetSeconds: 0, coveredSeconds: 30, observed: true, counts: { ...counts, video: -1 } }, 30, 0)).toThrow()
  })
})
