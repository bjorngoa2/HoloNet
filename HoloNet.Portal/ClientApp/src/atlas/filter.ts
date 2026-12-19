import type { AtlasNode, Layer } from './data'

export const layers: { id: Layer, label: string }[] = [
  { id: 'clients', label: 'Clients' },
  { id: 'network', label: 'Networking' },
  { id: 'services', label: 'Services' },
  { id: 'storage', label: 'Storage' },
]

export function filterNodes(nodes: AtlasNode[], query: string, layer: Layer | 'all'): AtlasNode[] {
  const search = query.trim().toLowerCase()
  return nodes.filter(node => {
    if (layer !== 'all' && node.layer !== layer) return false
    return !search || [node.id, node.name, node.label, node.description, node.detail, node.layer, ...(node.keywords ?? [])]
      .some(value => value.toLowerCase().includes(search))
  })
}

export function visibleMatches(matches: AtlasNode[], collapsed: boolean): Set<string> {
  const result = new Set(matches.map(node => node.id))
  if (collapsed && matches.some(node => node.group === 'services')) result.add('service-group')
  return result
}
