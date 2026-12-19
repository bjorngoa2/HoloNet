import type { NetworkChange, Resolution, ServiceCheck } from '../src/atlas/network'
import type { LeaseRecord } from './atlas-network-core'

export class NetworkChanges {
  private leases: Map<string, LeaseRecord['device']> | null = null
  private resolutions: Map<string, Resolution> | null = null
  private checks: Map<string, ServiceCheck> | null = null
  private events: NetworkChange[] = []

  private add(message: string, time: number) {
    this.events.unshift({ time, message: message.slice(0, 1024) })
    if (this.events.length > 100) this.events.length = 100
  }

  observeLeases(records: LeaseRecord[], time: number) {
    const current = new Map(records.map(record => [record.key, record.device]))
    if (this.leases) {
      for (const [key, device] of current) {
        const old = this.leases.get(key)
        if (!old) this.add(`Lease appeared: ${device.name} · ${device.address}`, time)
        else if (old.address !== device.address) this.add(`Lease address changed: ${device.name} · ${old.address} → ${device.address}`, time)
      }
      for (const [key, old] of this.leases) {
        if (!current.has(key)) this.add(`Lease no longer reported: ${old.name} · ${old.address}`, time)
      }
    }
    this.leases = current
  }

  observeResolutions(records: Resolution[], time: number) {
    const current = new Map(records.map(record => [record.hostname, record]))
    if (this.resolutions) for (const [hostname, record] of current) {
      const old = this.resolutions.get(hostname)
      if (!old) continue
      const before = old.status === 'failed' ? 'lookup failed' : [...old.addresses].sort().join(', ')
      const after = record.status === 'failed' ? 'lookup failed' : [...record.addresses].sort().join(', ')
      if (before !== after) this.add(`Resolution changed: ${hostname} · ${before} → ${after}`, time)
    }
    this.resolutions = current
  }

  observeChecks(records: ServiceCheck[], time: number) {
    const current = new Map(records.map(record => [record.nodeId, record]))
    if (this.checks) for (const [id, record] of current) {
      const old = this.checks.get(id)
      if (old && old.status !== record.status) this.add(`HTTP check changed: ${record.name} · ${old.status} → ${record.status}`, time)
    }
    this.checks = current
  }

  list(): NetworkChange[] { return this.events.slice() }
}
