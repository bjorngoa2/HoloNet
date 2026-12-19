import { ActivityWindow, parseLine } from './atlas-activity-core'

const container = process.argv[2] || 'holonet-nginx-1'
const port = Number(process.env.ATLAS_ACTIVITY_PORT || '9417')
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid ATLAS_ACTIVITY_PORT')

const activity = new ActivityWindow()
const startedAt = Date.now()
const logs = Bun.spawn(['docker', 'logs', '--follow', '--since', new Date().toISOString(), container], {
  stdout: 'pipe',
  stderr: 'ignore',
})
let available = true
void logs.exited.then(() => { available = false })

void (async () => {
  const decoder = new TextDecoder()
  let pending = ''
  for await (const chunk of logs.stdout) {
    pending += decoder.decode(chunk, { stream: true })
    const lines = pending.split('\n')
    pending = lines.pop() ?? ''
    for (const line of lines) {
      const service = parseLine(line)
      if (service) activity.add(service)
    }
    if (pending.length > 8192) pending = ''
  }
})()

let server: ReturnType<typeof Bun.serve>
try {
  server = Bun.serve({
    hostname: '127.0.0.1',
    port,
    fetch(request) {
      const url = new URL(request.url)
      if (request.method !== 'GET' || url.pathname !== '/atlas-activity') return new Response('Not found', { status: 404 })
      const windowSeconds = Number(url.searchParams.get('window') ?? 10)
      const offsetSeconds = Number(url.searchParams.get('offset') ?? 0)
      if (![10, 30, 60].includes(windowSeconds) || !Number.isInteger(offsetSeconds) || offsetSeconds < 0 || offsetSeconds + windowSeconds > 60) {
        return new Response('Invalid window', { status: 400 })
      }
      if (!available) return new Response('Log stream unavailable', { status: 503 })
      const now = Date.now()
      const coveredSeconds = Math.min(windowSeconds, Math.max(0, Math.floor((now - startedAt) / 1000) - offsetSeconds))
      return Response.json({ windowSeconds, offsetSeconds, coveredSeconds, observed: activity.observed, counts: activity.counts(windowSeconds, now, offsetSeconds) }, {
        headers: { 'Cache-Control': 'no-store' },
      })
    },
  })
} catch (error) {
  logs.kill()
  throw error
}
console.log(`Atlas collector listening on http://127.0.0.1:${server.port}; watching ${container}`)
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => { logs.kill(); server.stop(true); process.exit(0) })
}
