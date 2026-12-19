export type NetworkMode = 'off' | 'demo' | 'live'
export type Inventory = {
  state: 'ready' | 'unavailable' | 'not-configured'
  devices: { name: string, address: string, expiresAt: number | null }[]
}
export type ServiceCheck = {
  nodeId: string
  name: string
  status: 'up' | 'down'
  checkedAt: number
  durationMs: number
  httpStatus: number | null
}
export type Resolution = {
  nodeId: string
  hostname: string
  status: 'resolved' | 'failed'
  addresses: string[]
  expectedAddresses: string[]
  checkedAt: number
}
export type NetworkChange = { time: number, message: string }
export type NetworkSnapshot = {
  inventory: Inventory
  checks: ServiceCheck[]
  resolutions: Resolution[]
  changes: NetworkChange[]
}

export function resolutionStatus(result: Resolution): 'failed' | 'unexpected' | 'matching' | 'resolved' {
  if (result.status === 'failed') return 'failed'
  if (result.expectedAddresses.length === 0) return 'resolved'
  const normalize = (address: string) => address.includes(':') ? new URL(`http://[${address}]/`).hostname : address
  const actual = [...new Set(result.addresses.map(normalize))].sort().join(',')
  const expected = [...new Set(result.expectedAddresses.map(normalize))].sort().join(',')
  return actual === expected ? 'matching' : 'unexpected'
}

export const demoNetwork: NetworkSnapshot = {
  inventory: {
    state: 'ready',
    devices: [
      { name: 'Living room TV', address: '192.0.2.21', expiresAt: null },
      { name: 'Laptop', address: '192.0.2.42', expiresAt: null },
      { name: 'Media server', address: '192.0.2.10', expiresAt: null },
    ],
  },
  checks: [
    { nodeId: 'video', name: 'Video', status: 'up', checkedAt: 0, durationMs: 42, httpStatus: 200 },
    { nodeId: 'photos', name: 'Photos', status: 'up', checkedAt: 0, durationMs: 68, httpStatus: 200 },
    { nodeId: 'games', name: 'Games', status: 'down', checkedAt: 0, durationMs: 1200, httpStatus: null },
  ],
  resolutions: [
    { nodeId: 'video', hostname: 'video.example.test', status: 'resolved', addresses: ['192.0.2.10'], expectedAddresses: ['192.0.2.10'], checkedAt: 0 },
    { nodeId: 'photos', hostname: 'photos.example.test', status: 'resolved', addresses: ['192.0.2.15'], expectedAddresses: ['192.0.2.10'], checkedAt: 0 },
    { nodeId: 'games', hostname: 'games.example.test', status: 'failed', addresses: [], expectedAddresses: [], checkedAt: 0 },
  ],
  changes: [
    { time: 0, message: 'Lease address changed: Laptop · 192.0.2.41 → 192.0.2.42' },
    { time: 0, message: 'Resolution changed: photos.example.test · 192.0.2.10 → 192.0.2.15' },
  ],
}

export function parseNetwork(value: unknown): NetworkSnapshot {
  if (!value || typeof value !== 'object') throw new Error('Invalid network snapshot')
  const data = value as Record<string, unknown>
  if (!data.inventory || typeof data.inventory !== 'object' || !Array.isArray(data.checks) || data.checks.length > 20 ||
      !Array.isArray(data.resolutions) || data.resolutions.length > 20 || !Array.isArray(data.changes) || data.changes.length > 100) throw new Error('Invalid network snapshot')
  const inventory = data.inventory as Record<string, unknown>
  if (!['ready', 'unavailable', 'not-configured'].includes(String(inventory.state)) || !Array.isArray(inventory.devices) || inventory.devices.length > 1000 ||
      (inventory.state !== 'ready' && inventory.devices.length !== 0)) throw new Error('Invalid inventory')
  const devices = inventory.devices.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid device')
    const device = item as Record<string, unknown>
    if (typeof device.name !== 'string' || device.name.length > 253 || typeof device.address !== 'string' || device.address.length > 45 ||
        !(device.expiresAt === null || (typeof device.expiresAt === 'number' && Number.isSafeInteger(device.expiresAt) && device.expiresAt >= 0))) throw new Error('Invalid device')
    return { name: device.name, address: device.address, expiresAt: device.expiresAt as number | null }
  })
  const checks = data.checks.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid check')
    const check = item as Record<string, unknown>
    if (typeof check.nodeId !== 'string' || check.nodeId.length > 80 || typeof check.name !== 'string' || check.name.length > 100 ||
        (check.status !== 'up' && check.status !== 'down') || typeof check.checkedAt !== 'number' || !Number.isSafeInteger(check.checkedAt) || check.checkedAt < 0 ||
        typeof check.durationMs !== 'number' || !Number.isFinite(check.durationMs) || check.durationMs < 0 ||
        !(check.httpStatus === null || (typeof check.httpStatus === 'number' && Number.isInteger(check.httpStatus) && check.httpStatus >= 100 && check.httpStatus <= 599))) throw new Error('Invalid check')
    return { nodeId: check.nodeId, name: check.name, status: check.status, checkedAt: check.checkedAt, durationMs: check.durationMs, httpStatus: check.httpStatus } as ServiceCheck
  })
  const validIp = (address: unknown): address is string => {
    if (typeof address !== 'string' || address.length > 45) return false
    try { return Boolean(new URL(`http://${address.includes(':') ? `[${address}]` : address}/`).hostname) && /^[0-9a-f:.]+$/i.test(address) } catch { return false }
  }
  const resolutions = data.resolutions.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid resolution')
    const result = item as Record<string, unknown>
    if (typeof result.nodeId !== 'string' || result.nodeId.length > 80 || typeof result.hostname !== 'string' || result.hostname.length > 253 ||
        (result.status !== 'resolved' && result.status !== 'failed') || !Array.isArray(result.addresses) || result.addresses.length > 20 ||
        !result.addresses.every(validIp) || !Array.isArray(result.expectedAddresses) || result.expectedAddresses.length > 20 || !result.expectedAddresses.every(validIp) ||
        (result.status === 'failed' && result.addresses.length !== 0) || (result.status === 'resolved' && result.addresses.length === 0) ||
        typeof result.checkedAt !== 'number' || !Number.isSafeInteger(result.checkedAt) || result.checkedAt < 0) throw new Error('Invalid resolution')
    return result as Resolution
  })
  const changes = data.changes.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid change')
    const change = item as Record<string, unknown>
    if (typeof change.time !== 'number' || !Number.isSafeInteger(change.time) || change.time < 0 ||
        typeof change.message !== 'string' || change.message.length > 1024) throw new Error('Invalid change')
    return { time: change.time, message: change.message }
  })
  return { inventory: { state: inventory.state as Inventory['state'], devices }, checks, resolutions, changes }
}
