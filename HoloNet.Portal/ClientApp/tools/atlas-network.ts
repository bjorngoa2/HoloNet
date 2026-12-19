import { parseConfig, parseLeaseRecords, checkService, resolveHostname } from './atlas-network-core'
import type { LeaseRecord } from './atlas-network-core'
import { NetworkChanges } from './atlas-network-changes'
import type { Inventory, NetworkSnapshot } from '../src/atlas/network'

const configPath = process.argv[2]
if (!configPath) throw new Error('Supply a network collector JSON configuration file')
const config = parseConfig(JSON.parse(await Bun.file(configPath).text()))
const port = Number(process.env.ATLAS_NETWORK_PORT || 9418)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid ATLAS_NETWORK_PORT')
let snapshot: NetworkSnapshot = { inventory: { state: config.leaseFile ? 'unavailable' : 'not-configured', devices: [] }, checks: [], resolutions: [], changes: [] }
const history = new NetworkChanges()
let stopped = false
let timer: ReturnType<typeof setTimeout>

async function inventory(): Promise<{ inventory: Inventory, records: LeaseRecord[] | null }> {
  if (!config.leaseFile) return { inventory: { state: 'not-configured', devices: [] }, records: null }
  try {
    const file = Bun.file(config.leaseFile)
    if (!(await file.exists()) || file.size > 1048576) throw new Error('Lease file unavailable')
    const records = parseLeaseRecords(await file.text())
    return { inventory: { state: 'ready', devices: records.map(record => record.device) }, records }
  } catch {
    return { inventory: { state: 'unavailable', devices: [] }, records: null }
  }
}

async function updateNetwork() {
  const [leases, checks, resolutions] = await Promise.all([
    inventory(),
    Promise.all(config.checks.map(check => checkService(check))),
    Promise.all(config.dns.map(record => resolveHostname(record))),
  ])
  const now = Date.now()
  if (leases.records) history.observeLeases(leases.records, now)
  history.observeChecks(checks, now)
  history.observeResolutions(resolutions, now)
  snapshot = { inventory: leases.inventory, checks, resolutions, changes: history.list() }
  if (!stopped) timer = setTimeout(updateNetwork, config.intervalSeconds * 1000)
}

const server = Bun.serve({
  hostname: '127.0.0.1',
  port,
  fetch(request) {
    if (request.headers.get('host') !== `127.0.0.1:${port}`) return new Response('Invalid host', { status: 400 })
    if (request.method !== 'GET' || new URL(request.url).pathname !== '/atlas-network') return new Response('Not found', { status: 404 })
    return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } })
  },
})
void updateNetwork()
console.log(`Atlas network collector listening on http://127.0.0.1:${server.port}; ${config.checks.length} HTTP checks, ${config.dns.length} hostnames`)
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => { stopped = true; clearTimeout(timer); server.stop(true); process.exit(0) })
}
