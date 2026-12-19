import { describe, expect, test } from 'bun:test'
import { nodes } from '../src/atlas/data'
import { filterNodes, visibleMatches } from '../src/atlas/filter'

describe('atlas search and layer focus', () => {
  test('searches names, descriptions and hostnames case-insensitively', () => {
    expect(filterNodes(nodes, '  REVERSE PROXY ', 'all').map(node => node.id)).toEqual(['nginx'])
    expect(filterNodes(nodes, 'photos.goa.no', 'all').map(node => node.id)).toEqual(['photos'])
    expect(filterNodes(nodes, 'no such component', 'all')).toEqual([])
  })

  test('combines layer and search, including collapsed service matches', () => {
    const matches = filterNodes(nodes, 'video', 'services')
    expect(matches.map(node => node.id)).toEqual(['video'])
    expect(filterNodes(nodes, 'video', 'network')).toEqual([])
    expect(visibleMatches(matches, true).has('service-group')).toBe(true)
    expect(visibleMatches(matches, false).has('service-group')).toBe(false)
  })
})
