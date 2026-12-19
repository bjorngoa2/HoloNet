import { services } from './activity-hosts'
import type { Service } from './activity-hosts'
export { services } from './activity-hosts'
export type { Service } from './activity-hosts'
export type Counts = Record<Service, number>
export type ActivityMode = 'off' | 'demo' | 'live'
export type HeatSettings = {
  windowSeconds: 10 | 30 | 60
  medium: number
  high: number
  demoInterval: 1000 | 2000 | 5000
  glow: number
}

export const defaultSettings: HeatSettings = { windowSeconds: 10, medium: 3, high: 6, demoInterval: 2000, glow: 70 }

export function loadSettings(): HeatSettings {
  try {
    const stored = JSON.parse(localStorage.getItem('holonet-atlas-heat-settings') ?? 'null')
    if (!stored || typeof stored !== 'object') return defaultSettings
    const { windowSeconds, medium, high, demoInterval, glow } = stored
    if (![10, 30, 60].includes(windowSeconds) || !Number.isInteger(medium) || medium < 2 || medium > 10 ||
      !Number.isInteger(high) || high <= medium || high > 20 || ![1000, 2000, 5000].includes(demoInterval) ||
      !Number.isInteger(glow) || glow < 0 || glow > 100) return defaultSettings
    return { windowSeconds, medium, high, demoInterval, glow }
  } catch {
    return defaultSettings
  }
}

export const emptyCounts = (): Counts => ({ video: 0, photos: 0, games: 0 })

export function parseActivity(value: unknown, windowSeconds: number, offsetSeconds: number): { counts: Counts, observed: boolean, coveredSeconds: number } {
  if (!value || typeof value !== 'object') throw new Error('Invalid activity response')
  const data = value as Record<string, unknown>
  if (data.windowSeconds !== windowSeconds || data.offsetSeconds !== offsetSeconds ||
    typeof data.coveredSeconds !== 'number' || !Number.isInteger(data.coveredSeconds) || data.coveredSeconds < 0 || data.coveredSeconds > windowSeconds ||
    typeof data.observed !== 'boolean' || !data.counts || typeof data.counts !== 'object') {
    throw new Error('Invalid activity response')
  }
  const raw = data.counts as Record<string, unknown>
  const counts = emptyCounts()
  for (const service of services) {
    const count = raw[service]
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) throw new Error('Invalid activity count')
    counts[service] = count
  }
  return { counts, observed: data.observed, coveredSeconds: data.coveredSeconds }
}

export function heatLevel(count: number, settings: HeatSettings): number {
  if (count >= settings.high) return 3
  if (count >= settings.medium) return 2
  return count > 0 ? 1 : 0
}

export function nodeCount(id: string, counts: Counts): number | null {
  if (id === 'clients' || id === 'nginx' || id === 'service-group') return counts.video + counts.photos + counts.games
  if (services.some(service => service === id)) return counts[id as Service]
  return null
}

export function edgeCount(from: string, to: string, counts: Counts): number | null {
  if (from === 'clients' && to === 'nginx') return nodeCount('nginx', counts)
  if (from === 'nginx') return nodeCount(to, counts)
  return null
}

const demoFrames: Counts[] = [
  { video: 2, photos: 0, games: 1 },
  { video: 4, photos: 1, games: 0 },
  { video: 7, photos: 2, games: 1 },
  { video: 3, photos: 5, games: 2 },
  { video: 1, photos: 2, games: 6 },
  { video: 0, photos: 1, games: 3 },
]

export function demoCounts(frame: number): Counts {
  return demoFrames[((frame % demoFrames.length) + demoFrames.length) % demoFrames.length]
}
