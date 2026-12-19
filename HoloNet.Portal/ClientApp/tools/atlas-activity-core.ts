import { activityHosts, services as serviceNames } from '../src/atlas/activity-hosts'
import type { Service } from '../src/atlas/activity-hosts'
export { services as serviceNames } from '../src/atlas/activity-hosts'
export type { Service } from '../src/atlas/activity-hosts'
export type Counts = Record<Service, number>

export function parseLine(line: string): Service | null {
  const raw = line.endsWith('\r') ? line.slice(0, -1) : line
  return serviceNames.find(service => raw === `HOLO_ATLAS ${activityHosts[service]}`) ?? null
}

export class ActivityWindow {
  private buckets = new Map<number, Counts>()
  observed = false

  add(service: Service, now = Date.now()) {
    const second = Math.floor(now / 1000)
    const bucket = this.buckets.get(second) ?? { video: 0, photos: 0, games: 0 }
    bucket[service]++
    this.buckets.set(second, bucket)
    this.observed = true
    this.prune(second)
  }

  counts(windowSeconds: number, now = Date.now(), offsetSeconds = 0): Counts {
    const second = Math.floor(now / 1000)
    this.prune(second)
    const end = second - offsetSeconds
    const counts: Counts = { video: 0, photos: 0, games: 0 }
    for (const [time, bucket] of this.buckets) {
      if (time > end - windowSeconds && time <= end) {
        for (const service of serviceNames) counts[service] += bucket[service]
      }
    }
    return counts
  }

  private prune(second: number) {
    for (const time of this.buckets.keys()) {
      if (time <= second - 60 || time > second) this.buckets.delete(time)
    }
  }
}
