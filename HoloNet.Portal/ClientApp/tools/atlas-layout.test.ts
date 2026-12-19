import { describe, expect, test } from 'bun:test'
import { connections, nodes } from '../src/atlas/data'
import { layoutGraph, nodeHeight, nodeWidth } from '../src/atlas/layout'
import { topology } from '../src/atlas/topology'

describe('automatic atlas layout', () => {
  test('lays out new services without coordinates or overlapping nodes', () => {
    const expanded = topology(false, [
      ...nodes,
      { id: 'music', name: 'Music', label: 'SERVICE', description: 'Music library', detail: 'Music service.', layer: 'services', group: 'services' },
    ], [
      ...connections,
      { from: 'nginx', to: 'music', label: 'Music requests' },
      { from: 'music', to: 'storage', label: 'Music volume' },
    ])
    const result = layoutGraph(expanded.nodes, expanded.edges)
    expect(result.nodes).toHaveLength(8)
    expect(result.edges).toHaveLength(10)
    for (const [index, node] of result.nodes.entries()) {
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.y).toBeGreaterThanOrEqual(0)
      expect(node.x + nodeWidth).toBeLessThanOrEqual(result.width)
      expect(node.y + nodeHeight).toBeLessThanOrEqual(result.height)
      for (const other of result.nodes.slice(index + 1)) {
        expect(Math.abs(node.x - other.x) >= nodeWidth || Math.abs(node.y - other.y) >= nodeHeight).toBe(true)
      }
    }
    expect(result.edges.every(edge => edge.path.startsWith('M ') && !edge.path.includes('NaN'))).toBe(true)
    const collapsed = topology(true, expanded.nodes, expanded.edges)
    expect(collapsed.nodes.find(node => node.id === 'service-group')?.description).toBe('4 services')
    expect(collapsed.nodes.some(node => node.id === 'music')).toBe(false)
    expect(collapsed.edges.filter(edge => edge.from === 'nginx' && edge.to === 'service-group')).toHaveLength(1)
    expect(() => layoutGraph(collapsed.nodes, collapsed.edges)).not.toThrow()
  })

  test('handles cycles and disconnected nodes while rejecting invalid endpoints', () => {
    const graphNodes = nodes.slice(0, 3)
    const graphEdges = [
      { from: graphNodes[0].id, to: graphNodes[1].id, label: 'forward' },
      { from: graphNodes[1].id, to: graphNodes[0].id, label: 'return' },
    ]
    const result = layoutGraph(graphNodes, graphEdges)
    expect(result.nodes).toHaveLength(3)
    expect(result.edges.every(edge => !edge.path.includes('NaN'))).toBe(true)
    expect(() => layoutGraph(graphNodes, [{ from: 'missing', to: graphNodes[0].id, label: 'invalid' }])).toThrow()
  })
})
