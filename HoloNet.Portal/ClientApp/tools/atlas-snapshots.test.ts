import { describe, expect, test } from 'bun:test'
import { compareSnapshot, currentSnapshot, demoSnapshot, diffSnapshot, parseSnapshot } from '../src/atlas/snapshots'

describe('architecture snapshots', () => {
  test('compares saved topology with current architecture', () => {
    const snapshot = currentSnapshot()
    expect(compareSnapshot(parseSnapshot(JSON.stringify(snapshot)))).toEqual([])
    snapshot.nodes[0].name = 'Old client'
    snapshot.connections.pop()
    expect(compareSnapshot(snapshot)).toContain('Changed node: Clients')
    expect(compareSnapshot(snapshot)).toContain('Added connection: games → storage')
    expect(diffSnapshot(snapshot).nodes).toEqual([{ id: 'clients', kind: 'changed' }])
    expect(diffSnapshot(snapshot).connections).toEqual([{ from: 'games', to: 'storage', kind: 'added' }])
  })

  test('lists removals without trying to highlight absent items', () => {
    const snapshot = currentSnapshot()
    snapshot.nodes.push({ id: 'old', name: 'Old', label: '', description: '', detail: '' })
    snapshot.connections.push({ from: 'clients', to: 'old', label: '' })
    const difference = diffSnapshot(snapshot)
    expect(difference.changes).toContain('Removed node: Old')
    expect(difference.changes).toContain('Removed connection: clients → old')
    expect(difference.nodes).toEqual([])
    expect(difference.connections).toEqual([])
  })

  test('marks added components and changed connections on the current diagram', () => {
    const snapshot = currentSnapshot()
    snapshot.nodes.pop()
    snapshot.connections = snapshot.connections.filter(edge => edge.to !== 'storage')
    snapshot.connections[0].label = 'Previous label'
    const difference = diffSnapshot(snapshot)
    expect(difference.nodes).toEqual([{ id: 'storage', kind: 'added' }])
    expect(difference.connections).toContainEqual({ from: 'clients', to: 'nginx', kind: 'changed' })
    expect(difference.connections).toContainEqual({ from: 'games', to: 'storage', kind: 'added' })
  })

  test('rejects invalid snapshots and dangling links', () => {
    const snapshot = currentSnapshot()
    snapshot.connections[0].from = 'unknown'
    expect(() => parseSnapshot(JSON.stringify(snapshot))).toThrow()
    expect(() => parseSnapshot('{"version":2}')).toThrow()
  })

  test('demo compares simulated additions, changes and removals without changing the atlas', () => {
    const before = currentSnapshot()
    const demo = parseSnapshot(JSON.stringify(demoSnapshot()))
    const result = diffSnapshot(demo)
    expect(result.changes).toContain('Added node: Games')
    expect(result.changes).toContain('Changed node: Nginx')
    expect(result.changes).toContain('Removed node: Example retired component (demo)')
    expect(result.nodes).toContainEqual({ id: 'games', kind: 'added' })
    expect(currentSnapshot()).toEqual(before)
  })
})
