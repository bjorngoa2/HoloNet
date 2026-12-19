import { describe, expect, test } from 'bun:test'
import { checkService, parseConfig, parseLeaseRecords, parseLeases, resolveHostname } from './atlas-network-core'
import { NetworkChanges } from './atlas-network-changes'
import { demoNetwork, parseNetwork, resolutionStatus } from '../src/atlas/network'

describe('network inventory and checks', () => {
  test('reads active dnsmasq leases without exposing identifiers or claiming presence', () => {
    const text = '2000 aa:bb:cc:dd:ee:ff 192.0.2.1 laptop client-id\n500 aa:bb:cc:dd:ee:01 192.0.2.2 old *\n0 aa:bb:cc:dd:ee:02 192.0.2.3 * *\nduid 00:01\n'
    expect(parseLeases(text, 1000000)).toEqual([
      { name: 'laptop', address: '192.0.2.1', expiresAt: 2000000 },
      { name: 'Unnamed device', address: '192.0.2.3', expiresAt: null },
    ])
    expect(() => parseLeases('not a lease')).toThrow()
  })

  test('only accepts configured nodes and credential-free HTTP endpoints', () => {
    expect(parseConfig({ checks: [{ nodeId: 'video', name: 'Video', url: 'http://127.0.0.1:8000/' }] }).checks).toHaveLength(1)
    expect(() => parseConfig({ checks: [{ nodeId: 'video', name: 'Video', url: 'http://user:pass@localhost/' }] })).toThrow()
    expect(() => parseConfig({ checks: [{ nodeId: 'missing', name: 'Missing', url: 'http://localhost/' }] })).toThrow()
    expect(() => parseConfig({ checks: [{ nodeId: 'video', name: 'Video', url: 'file:///test' }] })).toThrow()
    expect(() => parseConfig({ checks: [
      { nodeId: 'video', name: 'One', url: 'http://localhost/' },
      { nodeId: 'video', name: 'Two', url: 'http://localhost/' },
    ] })).toThrow()
    expect(() => parseConfig({ leaseFile: 'relative' })).toThrow()
  })

  test('reports HTTP results without following redirects', async () => {
    const config = parseConfig({ checks: [{ nodeId: 'video', name: 'Video', url: 'http://127.0.0.1/' }] }).checks[0]
    let options: RequestInit | undefined
    const result = await checkService(config, (async (_url, init) => { options = init; return new Response(null, { status: 302 }) }) as typeof fetch)
    expect(options?.redirect).toBe('manual')
    expect(result.status).toBe('up')
    expect(result.httpStatus).toBe(302)
    const errorResponse = await checkService(config, (async () => new Response(null, { status: 503 })) as typeof fetch)
    expect(errorResponse.status).toBe('down')
    expect(errorResponse.httpStatus).toBe(503)
    const failed = await checkService(config, (async () => { throw new Error('offline') }) as typeof fetch)
    expect(failed.status).toBe('down')
    expect(failed.httpStatus).toBeNull()
  })

  test('validates snapshots and rejects unavailable inventories with devices', () => {
    expect(parseNetwork(demoNetwork)).toEqual(demoNetwork)
    expect(() => parseNetwork({ inventory: { state: 'unavailable', devices: demoNetwork.inventory.devices }, checks: [] })).toThrow()
    expect(() => parseNetwork({ inventory: { state: 'ready', devices: [] }, checks: [{ ...demoNetwork.checks[0], durationMs: -1 }] })).toThrow()
  })

  test('checks only configured hostnames and compares complete address sets', async () => {
    const config = parseConfig({ dns: [{ nodeId: 'video', hostname: 'Video.Example.test', expectedAddresses: ['192.0.2.1', '::1'] }] })
    expect(config.dns[0].hostname).toBe('video.example.test')
    expect(() => parseConfig({ dns: [{ nodeId: 'video', hostname: 'bad/path' }] })).toThrow()
    expect(() => parseConfig({ dns: [{ nodeId: 'video', hostname: 'example.test', expectedAddresses: ['not-an-ip'] }] })).toThrow()
    const resolver = (async () => [{ address: '::1', family: 6 }, { address: '192.0.2.1', family: 4 }]) as any
    const result = await resolveHostname(config.dns[0], resolver)
    expect(resolutionStatus(result)).toBe('matching')
    expect(resolutionStatus({ ...result, addresses: ['192.0.2.2'] })).toBe('unexpected')
    const failure = await resolveHostname(config.dns[0], (async () => { throw new Error('not found') }) as any)
    expect(resolutionStatus(failure)).toBe('failed')
    expect(failure.addresses).toEqual([])
  })

  test('records lease, resolution, and check changes after their baselines', () => {
    const history = new NetworkChanges()
    const lease = (ip: string) => parseLeaseRecords(`0 aa:bb:cc:dd:ee:ff ${ip} laptop client-id`)
    const resolution = demoNetwork.resolutions[0]
    const check = demoNetwork.checks[0]
    history.observeLeases(lease('192.0.2.1'), 100)
    history.observeResolutions([resolution], 100)
    history.observeChecks([check], 100)
    expect(history.list()).toEqual([])
    history.observeLeases(lease('192.0.2.2'), 200)
    history.observeResolutions([{ ...resolution, addresses: ['192.0.2.11'] }], 200)
    history.observeChecks([{ ...check, status: 'down' }], 200)
    expect(history.list().map(event => event.message)).toEqual([
      'HTTP check changed: Video · up → down',
      'Resolution changed: video.example.test · 192.0.2.10 → 192.0.2.11',
      'Lease address changed: laptop · 192.0.2.1 → 192.0.2.2',
    ])
    history.observeLeases([], 300)
    expect(history.list()[0].message).toContain('Lease no longer reported')
    expect(JSON.stringify(history.list())).not.toContain('aa:bb:cc')
  })
})
