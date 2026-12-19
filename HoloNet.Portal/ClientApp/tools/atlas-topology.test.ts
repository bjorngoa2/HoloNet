import { describe, expect, test } from 'bun:test'
import { highlightedConnection, highlightedPaths, topology } from '../src/atlas/topology'

describe('diagram navigation', () => {
  test('collapses service nodes into one connected group', () => {
    const graph = topology(true)
    expect(graph.nodes.some(node => node.id === 'video')).toBe(false)
    expect(graph.nodes.some(node => node.id === 'service-group')).toBe(true)
    expect(graph.edges.some(edge => edge.from === 'nginx' && edge.to === 'service-group')).toBe(true)
  })

  test('highlights a full selected path without unrelated branches', () => {
    const paths = highlightedPaths('video', topology(false).edges)
    expect(paths.has('clients:nginx')).toBe(true)
    expect(paths.has('nginx:video')).toBe(true)
    expect(paths.has('video:storage')).toBe(true)
    expect(paths.has('nginx:games')).toBe(false)
    expect(paths.has('clients:dns')).toBe(false)
    expect(highlightedConnection('nginx', 'video', topology(false).edges)).toEqual(paths)
  })
})
