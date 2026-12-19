import { connections, nodes } from './data'

type SnapshotNode = { id: string, name: string, label: string, description: string, detail: string }
type SnapshotEdge = { from: string, to: string, label: string }
type Snapshot = { version: 1, nodes: SnapshotNode[], connections: SnapshotEdge[] }
export type SnapshotComparison = {
  changes: string[]
  nodes: { id: string, kind: 'added' | 'changed' }[]
  connections: { from: string, to: string, kind: 'added' | 'changed' }[]
}

export function currentSnapshot(): Snapshot {
  return {
    version: 1,
    nodes: nodes.map(({ id, name, label, description, detail }) => ({ id, name, label, description, detail })),
    connections: connections.map(({ from, to, label }) => ({ from, to, label })),
  }
}

export function demoSnapshot(): Snapshot {
  const previous = currentSnapshot()
  const added = nodes.findLast(node => node.group === 'services') ?? nodes.at(-1)
  if (added) {
    previous.nodes = previous.nodes.filter(node => node.id !== added.id)
    previous.connections = previous.connections.filter(edge => edge.from !== added.id && edge.to !== added.id)
  }
  const changed = previous.nodes.find(node => node.id === 'nginx') ?? previous.nodes[0]
  if (changed) {
    changed.description = `${changed.description} (demo earlier version)`
    let id = 'demo-retired-component'
    while (previous.nodes.some(node => node.id === id)) id += '-example'
    previous.nodes.push({ id, name: 'Example retired component (demo)', label: 'DEMO', description: 'Simulated component', detail: 'Not part of the actual architecture.' })
    previous.connections.push({ from: changed.id, to: id, label: 'Simulated connection' })
  }
  return previous
}

export function parseSnapshot(text: string): Snapshot {
  if (text.length > 262144) throw new Error('Snapshot is too large')
  const value: unknown = JSON.parse(text)
  if (!value || typeof value !== 'object') throw new Error('Invalid snapshot')
  const data = value as Record<string, unknown>
  if (data.version !== 1 || !Array.isArray(data.nodes) || !Array.isArray(data.connections) || data.nodes.length > 1000 || data.connections.length > 5000) {
    throw new Error('Unsupported snapshot')
  }
  const read = (item: unknown, keys: string[]) => {
    if (!item || typeof item !== 'object' || keys.some(key => typeof (item as Record<string, unknown>)[key] !== 'string' || ((item as Record<string, string>)[key]).length > 1000)) {
      throw new Error('Invalid snapshot entry')
    }
    return Object.fromEntries(keys.map(key => [key, (item as Record<string, string>)[key]]))
  }
  const parsedNodes = data.nodes.map(item => read(item, ['id', 'name', 'label', 'description', 'detail']) as SnapshotNode)
  const parsedEdges = data.connections.map(item => read(item, ['from', 'to', 'label']) as SnapshotEdge)
  const ids = new Set(parsedNodes.map(node => node.id))
  const edgeIds = new Set(parsedEdges.map(edge => JSON.stringify([edge.from, edge.to])))
  if (ids.size !== parsedNodes.length || edgeIds.size !== parsedEdges.length || parsedNodes.some(node => !node.id) ||
    parsedEdges.some(edge => !ids.has(edge.from) || !ids.has(edge.to))) throw new Error('Invalid snapshot relationships')
  return { version: 1, nodes: parsedNodes, connections: parsedEdges }
}

export function diffSnapshot(previous: Snapshot, current = currentSnapshot()): SnapshotComparison {
  const changes: string[] = []
  const changedNodes: SnapshotComparison['nodes'] = []
  const changedConnections: SnapshotComparison['connections'] = []
  const before = new Map(previous.nodes.map(node => [node.id, node]))
  const after = new Map(current.nodes.map(node => [node.id, node]))
  for (const [id, node] of before) {
    if (!after.has(id)) changes.push(`Removed node: ${node.name}`)
    else if (JSON.stringify(node) !== JSON.stringify(after.get(id))) {
      changes.push(`Changed node: ${after.get(id)!.name}`)
      changedNodes.push({ id, kind: 'changed' })
    }
  }
  for (const [id, node] of after) if (!before.has(id)) {
    changes.push(`Added node: ${node.name}`)
    changedNodes.push({ id, kind: 'added' })
  }
  const key = (edge: SnapshotEdge) => JSON.stringify([edge.from, edge.to])
  const oldEdges = new Map(previous.connections.map(edge => [key(edge), edge]))
  const newEdges = new Map(current.connections.map(edge => [key(edge), edge]))
  for (const [id, edge] of oldEdges) {
    if (!newEdges.has(id)) changes.push(`Removed connection: ${edge.from} → ${edge.to}`)
    else if (edge.label !== newEdges.get(id)!.label) {
      changes.push(`Changed connection: ${edge.from} → ${edge.to}`)
      changedConnections.push({ from: edge.from, to: edge.to, kind: 'changed' })
    }
  }
  for (const [id, edge] of newEdges) if (!oldEdges.has(id)) {
    changes.push(`Added connection: ${edge.from} → ${edge.to}`)
    changedConnections.push({ from: edge.from, to: edge.to, kind: 'added' })
  }
  return { changes, nodes: changedNodes, connections: changedConnections }
}

export function compareSnapshot(previous: Snapshot, current = currentSnapshot()): string[] {
  return diffSnapshot(previous, current).changes
}
