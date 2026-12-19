import { isIP } from 'node:net'
import { isAbsolute } from 'node:path'
import { lookup } from 'node:dns/promises'
import { nodes } from '../src/atlas/data'
import type { Inventory, ServiceCheck, Resolution } from '../src/atlas/network'

export type NetworkConfig = {
  leaseFile: string | null
  intervalSeconds: number
  checks: { nodeId: string, name: string, url: string }[]
  dns: { nodeId: string, hostname: string, expectedAddresses: string[] }[]
}

export function parseConfig(value: unknown): NetworkConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Config must be an object')
  const raw = value as Record<string, unknown>
  const leaseFile = raw.leaseFile ?? null
  const intervalSeconds = raw.intervalSeconds ?? 30
  const checks = raw.checks ?? []
  const dns = raw.dns ?? []
  if (!(leaseFile === null || (typeof leaseFile === 'string' && isAbsolute(leaseFile))) ||
      typeof intervalSeconds !== 'number' || !Number.isInteger(intervalSeconds) || intervalSeconds < 10 || intervalSeconds > 3600 ||
      !Array.isArray(checks) || checks.length > 20 || !Array.isArray(dns) || dns.length > 20) throw new Error('Invalid network collector configuration')
  const seen = new Set<string>()
  const parsed = checks.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid check configuration')
    const check = item as Record<string, unknown>
    if (typeof check.nodeId !== 'string' || !nodes.some(node => node.id === check.nodeId) || seen.has(check.nodeId) ||
        typeof check.name !== 'string' || !check.name.trim() || check.name.length > 100 ||
        typeof check.url !== 'string' || check.url.length > 2048) throw new Error('Invalid check configuration')
    let url: URL
    try { url = new URL(check.url) } catch { throw new Error('Invalid check URL') }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) throw new Error('Only credential-free HTTP(S) URLs without fragments are supported')
    seen.add(check.nodeId)
    return { nodeId: check.nodeId, name: check.name, url: url.href }
  })
  const seenHostnames = new Set<string>()
  const parsedDns = dns.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid hostname configuration')
    const record = item as Record<string, unknown>
    const hostname = typeof record.hostname === 'string' ? record.hostname.toLowerCase() : ''
    const expectedAddresses = record.expectedAddresses ?? []
    if (typeof record.nodeId !== 'string' || !nodes.some(node => node.id === record.nodeId) ||
        hostname.length > 253 || !hostname || !hostname.split('.').every(label => /^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(label)) ||
        seenHostnames.has(hostname) || !Array.isArray(expectedAddresses) || expectedAddresses.length > 20 ||
        !expectedAddresses.every(address => typeof address === 'string' && isIP(address) !== 0)) throw new Error('Invalid hostname configuration')
    seenHostnames.add(hostname)
    return { nodeId: record.nodeId, hostname, expectedAddresses: expectedAddresses as string[] }
  })
  return { leaseFile, intervalSeconds, checks: parsed, dns: parsedDns }
}

export type LeaseRecord = { key: string, device: Inventory['devices'][number] }
export function parseLeaseRecords(text: string, now = Date.now()): LeaseRecord[] {
  const records: LeaseRecord[] = []
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('duid ')) continue
    const parts = line.trim().split(/\s+/)
    const expiry = Number(parts[0])
    if (parts.length !== 5 || !/^\d+$/.test(parts[0]) || !Number.isSafeInteger(expiry) || expiry * 1000 > Number.MAX_SAFE_INTEGER ||
        !isIP(parts[2]) || parts[3].length > 253) throw new Error('Invalid dnsmasq lease file')
    if (expiry !== 0 && expiry * 1000 <= now) continue
    const key = parts[1] === '*' ? `address:${parts[2]}` : `${parts[1].toLowerCase()}|${parts[4].toLowerCase()}`
    records.push({ key, device: { name: parts[3] === '*' ? 'Unnamed device' : parts[3], address: parts[2], expiresAt: expiry === 0 ? null : expiry * 1000 } })
    if (records.length > 1000) throw new Error('Too many leases')
  }
  const counts = new Map<string, number>()
  for (const record of records) counts.set(record.key, (counts.get(record.key) ?? 0) + 1)
  return records.map(record => counts.get(record.key)! > 1 ? { ...record, key: `${record.key}|${record.device.address}` } : record)
}

export function parseLeases(text: string, now = Date.now()): Inventory['devices'] {
  return parseLeaseRecords(text, now).map(record => record.device)
}

export async function resolveHostname(record: NetworkConfig['dns'][number], resolver: typeof lookup = lookup): Promise<Resolution> {
  let addresses: string[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const result = await Promise.race([
      resolver(record.hostname, { all: true }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Resolution timeout')), 4000) }),
    ])
    addresses = [...new Set(result.map(item => item.address))].sort()
    if (addresses.length === 0 || addresses.length > 20 || addresses.some(address => isIP(address) === 0)) addresses = []
  } catch {
    addresses = []
  } finally {
    clearTimeout(timer)
  }
  return { ...record, status: addresses.length ? 'resolved' : 'failed', addresses, checkedAt: Date.now() }
}

export async function checkService(check: NetworkConfig['checks'][number], fetcher: typeof fetch = fetch): Promise<ServiceCheck> {
  const start = performance.now()
  let httpStatus: number | null = null
  try {
    const response = await fetcher(check.url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(4000) })
    httpStatus = response.status
    await response.body?.cancel()
  } catch {
    // A failed request has no HTTP response.
  }
  return {
    nodeId: check.nodeId,
    name: check.name,
    status: httpStatus !== null && httpStatus >= 200 && httpStatus < 400 ? 'up' : 'down',
    checkedAt: Date.now(),
    durationMs: Math.round(performance.now() - start),
    httpStatus,
  }
}
