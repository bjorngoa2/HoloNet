import { connections, nodes } from './data'
import type { AtlasNode } from './data'

export type Edge = { from: string, to: string, label: string }

export function topology(collapsed: boolean, sourceNodes: AtlasNode[] = nodes, sourceEdges: Edge[] = connections): { nodes: AtlasNode[], edges: Edge[] } {
  const services = sourceNodes.filter(node => node.group === 'services')
  if (!collapsed || services.length === 0) return { nodes: sourceNodes, edges: sourceEdges }
  const serviceIds = new Set(services.map(node => node.id))
  const group: AtlasNode = {
    id: 'service-group', name: 'Services', label: 'SERVICE GROUP', layer: 'services',
    description: `${services.length} services`,
    detail: `Services: ${services.map(node => node.name).join(', ')}.`,
  }
  const merged = new Map<string, Edge>()
  for (const edge of sourceEdges) {
    const from = serviceIds.has(edge.from) ? group.id : edge.from
    const to = serviceIds.has(edge.to) ? group.id : edge.to
    if (from === to) continue
    const key = JSON.stringify([from, to])
    if (!merged.has(key)) merged.set(key, { from, to, label: from === edge.from && to === edge.to ? edge.label : 'Service connections' })
  }
  return { nodes: [...sourceNodes.filter(node => !serviceIds.has(node.id)), group], edges: [...merged.values()] }
}

function trace(start: string, direction: 'from' | 'to', edges: Edge[]): Set<string> {
  const result = new Set<string>()
  const visited = new Set<string>()
  const visit = (id: string) => {
    if (visited.has(id)) return
    visited.add(id)
    for (const edge of edges) {
      const source = direction === 'from' ? edge.to : edge.from
      const destination = direction === 'from' ? edge.from : edge.to
      if (source === id) {
        result.add(`${edge.from}:${edge.to}`)
        visit(destination)
      }
    }
  }
  visit(start)
  return result
}

export function highlightedPaths(selected: string | null, edges: Edge[]): Set<string> {
  if (!selected) return new Set()
  return new Set([...trace(selected, 'from', edges), ...trace(selected, 'to', edges)])
}

export function highlightedConnection(from: string, to: string, edges: Edge[]): Set<string> {
  return new Set([...trace(from, 'from', edges), `${from}:${to}`, ...trace(to, 'to', edges)])
}
