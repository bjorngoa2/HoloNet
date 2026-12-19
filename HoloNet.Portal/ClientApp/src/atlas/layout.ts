import { graphlib, layout } from '@dagrejs/dagre'
import type { AtlasNode } from './data'
import type { Edge } from './topology'

export const nodeWidth = 210
export const nodeHeight = 98
type Point = { x: number, y: number }
export type LayoutNode = AtlasNode & { x: number, y: number }
export type LayoutEdge = Edge & { path: string }

function smoothPath(points: Point[]): string {
  if (points.length < 2) throw new Error('Connection has no route')
  let path = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const point = points[i]
    const next = points[i + 1]
    path += ` Q ${point.x} ${point.y} ${(point.x + next.x) / 2} ${(point.y + next.y) / 2}`
  }
  const last = points[points.length - 1]
  return `${path} L ${last.x} ${last.y}`
}

export function layoutGraph(nodes: AtlasNode[], edges: Edge[]): { nodes: LayoutNode[], edges: LayoutEdge[], width: number, height: number } {
  if (nodes.length === 0) {
    if (edges.length) throw new Error('Connections require nodes')
    return { nodes: [], edges: [], width: 240, height: 180 }
  }
  const ids = new Set(nodes.map(node => node.id))
  if (ids.size !== nodes.length || ids.has('')) throw new Error('Node identifiers must be unique and nonempty')
  const graph = new graphlib.Graph({ multigraph: true })
  graph.setGraph({ rankdir: 'LR', ranksep: 100, nodesep: 55, edgesep: 30, marginx: 65, marginy: 65 })
  graph.setDefaultEdgeLabel(() => ({}))
  for (const node of nodes) graph.setNode(node.id, { width: nodeWidth, height: nodeHeight })
  edges.forEach((edge, index) => {
    if (!ids.has(edge.from) || !ids.has(edge.to)) throw new Error(`Unknown connection endpoint: ${edge.from} → ${edge.to}`)
    graph.setEdge(edge.from, edge.to, {}, String(index))
  })
  layout(graph)
  return {
    nodes: nodes.map(node => {
      const position = graph.node(node.id)
      return { ...node, x: position.x - nodeWidth / 2, y: position.y - nodeHeight / 2 }
    }),
    edges: edges.map((edge, index) => ({ ...edge, path: smoothPath(graph.edge(edge.from, edge.to, String(index)).points) })),
    width: graph.graph().width!,
    height: graph.graph().height!,
  }
}
