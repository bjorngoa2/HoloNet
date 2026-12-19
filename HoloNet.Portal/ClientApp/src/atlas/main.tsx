import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { topology, highlightedPaths, highlightedConnection } from './topology'
import { demoSnapshot, diffSnapshot, currentSnapshot, parseSnapshot } from './snapshots'
import type { SnapshotComparison } from './snapshots'
import { nodes } from './data'
import type { AtlasNode, Layer } from './data'
import { filterNodes, layers, visibleMatches } from './filter'
import { layoutGraph, nodeWidth, nodeHeight } from './layout'
import { defaultSettings, demoCounts, edgeCount, emptyCounts, heatLevel, loadSettings, nodeCount, parseActivity } from './activity'
import type { ActivityMode, Counts } from './activity'
import { NetworkPanel } from './NetworkPanel'
import { TrafficPanel } from './TrafficPanel'
import { useNetwork } from './useNetwork'
import './style.css'

export function App() {
  const network = useNetwork()
  const [selected, setSelected] = useState<string | null>(null)
  const [selectedEdge, setSelectedEdge] = useState<{ from: string, to: string } | null>(null)
  const [paused, setPaused] = useState(false)
  const [controlsHidden, setControlsHidden] = useState(false)
  const [scale, setScale] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [collapsed, setCollapsed] = useState(false)
  const [query, setQuery] = useState('')
  const [layer, setLayer] = useState<Layer | 'all'>('all')
  const [activityMode, setActivityMode] = useState<ActivityMode>('demo')
  const [settings, setSettings] = useState(loadSettings)
  const [offset, setOffset] = useState(0)
  const [counts, setCounts] = useState<Counts>(emptyCounts)
  const [activityStatus, setActivityStatus] = useState('Simulated requests')
  const [liveObserved, setLiveObserved] = useState(false)
  const [snapshotResult, setSnapshotResult] = useState<
    | { kind: 'loading', file: string }
    | { kind: 'success', file: string, comparison: SnapshotComparison, demo?: boolean }
    | { kind: 'error', file: string, message: string }
    | null
  >(null)
  const [detailPosition, setDetailPosition] = useState<{ x: number, y: number } | null>(null)
  const viewport = useRef<HTMLElement>(null)
  const detail = useRef<HTMLElement>(null)
  const mapScroll = useRef<HTMLDivElement>(null)
  const pan = useRef<{ pointerId: number, x: number, y: number, left: number, top: number } | null>(null)
  const lastTap = useRef<{ time: number, x: number, y: number } | null>(null)
  const nodeButtons = useRef<Record<string, HTMLButtonElement | null>>({})
  const searchPanel = useRef<HTMLDetailsElement>(null)
  const atlasControls = useRef<HTMLDivElement>(null)
  const snapshotResults = useRef<HTMLDivElement>(null)
  const snapshotInput = useRef<HTMLInputElement>(null)
  const snapshotRequest = useRef(0)
  const pendingSearchFocus = useRef<string | null>(null)
  const edgeButtons = useRef<Record<string, SVGGElement | null>>({})
  const drag = useRef<{ pointerId: number, offsetX: number, offsetY: number } | null>(null)
  const graph = useMemo(() => topology(collapsed), [collapsed])
  const diagram = useMemo(() => layoutGraph(graph.nodes, graph.edges), [graph])
  const active = graph.nodes.find(node => node.id === selected)
  const activeEdge = graph.edges.find(edge => edge.from === selectedEdge?.from && edge.to === selectedEdge?.to)
  const related = graph.edges.filter(edge => edge.from === selected || edge.to === selected)
  const highlighted = activeEdge ? highlightedConnection(activeEdge.from, activeEdge.to, graph.edges) : highlightedPaths(selected, graph.edges)
  const matches = useMemo(() => filterNodes(nodes, query, layer), [query, layer])
  const matchesOnDiagram = useMemo(() => visibleMatches(matches, collapsed), [matches, collapsed])
  const filterActive = query.trim().length > 0 || layer !== 'all'
  const graphScale = scale * zoom
  const snapshotMarks = useMemo(() => {
    const nodeMarks = new Map<string, 'added' | 'changed'>()
    const edgeMarks = new Map<string, 'added' | 'changed'>()
    if (snapshotResult?.kind !== 'success') return { nodes: nodeMarks, edges: edgeMarks }
    const visibleId = (id: string) => collapsed && nodes.find(node => node.id === id)?.group === 'services' ? 'service-group' : id
    for (const change of snapshotResult.comparison.nodes) {
      const id = visibleId(change.id)
      nodeMarks.set(id, id === 'service-group' ? 'changed' : change.kind)
    }
    for (const change of snapshotResult.comparison.connections) {
      const from = visibleId(change.from)
      const to = visibleId(change.to)
      if (from !== to) edgeMarks.set(`${from}:${to}`, from !== change.from || to !== change.to ? 'changed' : change.kind)
    }
    return { nodes: nodeMarks, edges: edgeMarks }
  }, [snapshotResult, collapsed])

  useEffect(() => {
    if (snapshotResult && snapshotResult.kind !== 'loading') snapshotResults.current?.scrollIntoView({ block: 'end', behavior: 'auto' })
  }, [snapshotResult])

  function focusNode(id: string) {
    const node = nodeButtons.current[id]
    node?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' })
    node?.focus({ preventScroll: true })
  }

  function selectSearchResult(node: AtlasNode) {
    if (window.matchMedia('(max-width: 700px)').matches) {
      if (searchPanel.current) searchPanel.current.open = false
      atlasControls.current?.querySelectorAll<HTMLDetailsElement>('.network-settings[open]').forEach(panel => { panel.open = false })
    }
    setSelectedEdge(null)
    if (selected === node.id && !(collapsed && node.group === 'services')) {
      focusNode(node.id)
      return
    }
    pendingSearchFocus.current = node.id
    setSelected(node.id)
    if (collapsed && node.group === 'services') setCollapsed(false)
  }

  useEffect(() => {
    const id = pendingSearchFocus.current
    if (!id || !nodeButtons.current[id]) return
    pendingSearchFocus.current = null
    focusNode(id)
  }, [selected, collapsed])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target
      if (event.key.toLowerCase() !== 'h' || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"]')))) return
      event.preventDefault()
      if (!controlsHidden) {
        setSelected(null)
        setSelectedEdge(null)
        mapScroll.current?.focus({ preventScroll: true })
      }
      setControlsHidden(!controlsHidden)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [controlsHidden])

  useEffect(() => {
    try { localStorage.setItem('holonet-atlas-heat-settings', JSON.stringify(settings)) } catch { /* Storage is optional. */ }
  }, [settings])

  useEffect(() => {
    if (activityMode === 'off') return
    if (activityMode === 'demo') {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
      let frame = 0
      let timer: ReturnType<typeof setInterval> | undefined
      const start = () => {
        if (timer) clearInterval(timer)
        setCounts(demoCounts(-Math.round(offset * 1000 / settings.demoInterval)))
        setActivityStatus(reducedMotion.matches || paused ? 'Simulated requests · static' : 'Simulated requests')
        if (!reducedMotion.matches && !paused) timer = setInterval(() => setCounts(demoCounts(++frame - Math.round(offset * 1000 / settings.demoInterval))), settings.demoInterval)
      }
      start()
      reducedMotion.addEventListener('change', start)
      return () => {
        if (timer) clearInterval(timer)
        reducedMotion.removeEventListener('change', start)
      }
    }

    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const controller = new AbortController()
    const poll = async () => {
      try {
        const response = await fetch(`/atlas-activity?window=${settings.windowSeconds}&offset=${offset}`, { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]) })
        if (!response.ok) throw new Error('Activity collector unavailable')
        const result = parseActivity(await response.json(), settings.windowSeconds, offset)
        if (!stopped) {
          setCounts(result.counts)
          setLiveObserved(result.observed && result.coveredSeconds > 0)
          setActivityStatus(!result.observed ? 'Waiting for first observed request' : result.coveredSeconds === 0 ? 'No history for this period' : result.coveredSeconds < settings.windowSeconds ? `Partial history · ${result.coveredSeconds}s collected` : 'Completed requests')
        }
      } catch {
        if (!stopped) {
          setCounts(emptyCounts())
          setLiveObserved(false)
          setActivityStatus('Live unavailable · start the collector')
        }
      }
      if (!stopped) timer = setTimeout(poll, 3000)
    }
    setCounts(emptyCounts())
    setLiveObserved(false)
    setActivityStatus('Connecting to activity collector')
    void poll()
    return () => {
      stopped = true
      controller.abort()
      if (timer) clearTimeout(timer)
    }
  }, [activityMode, paused, settings.demoInterval, settings.windowSeconds, offset])

  function moveDetail(x: number, y: number) {
    if (!viewport.current || !detail.current) return
    const bounds = viewport.current.getBoundingClientRect()
    const panel = detail.current.getBoundingClientRect()
    setDetailPosition({
      x: Math.max(0, Math.min(x, bounds.width - panel.width)),
      y: Math.max(0, Math.min(y, bounds.height - panel.height)),
    })
  }

  function closeDetail() {
    if (detail.current?.contains(document.activeElement)) {
      if (selected) nodeButtons.current[selected]?.focus()
      else if (activeEdge) edgeButtons.current[`${activeEdge.from}:${activeEdge.to}`]?.focus()
    }
    setSelected(null)
    setSelectedEdge(null)
  }

  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      const { width: availableWidth, height: availableHeight } = entry.contentRect
      setScale(Math.max(0.75, Math.min(1.8, (availableWidth - 48) / diagram.width, (availableHeight - 48) / diagram.height)))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [diagram.width, diagram.height])

  useEffect(() => {
    if (!viewport.current || !detail.current || (!selected && !selectedEdge)) return
    const observer = new ResizeObserver(() => {
      const bounds = viewport.current?.getBoundingClientRect()
      const panel = detail.current?.getBoundingClientRect()
      if (!bounds || !panel) return
      setDetailPosition(position => {
        if (!position) return null
        const x = Math.max(0, Math.min(position.x, bounds.width - panel.width))
        const y = Math.max(0, Math.min(position.y, bounds.height - panel.height))
        return x === position.x && y === position.y ? position : { x, y }
      })
    })
    observer.observe(viewport.current)
    observer.observe(detail.current)
    return () => observer.disconnect()
  }, [selected, selectedEdge])

  return (
    <main ref={viewport} className={`atlas ${paused ? 'is-paused' : ''}`} onKeyDown={event => {
      if (event.key === 'Escape') closeDetail()
    }}>
      <h1 className="sr-only">HoloNet system atlas: illustrative architecture with optional request activity</h1>
      <div ref={mapScroll} className="map-scroll" tabIndex={0} aria-label="System diagram: scroll or drag to pan; press H to show or hide controls"
        onPointerDown={event => {
          if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as Element).closest('button,[role="button"]')) return
          pan.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={event => {
          if (pan.current?.pointerId !== event.pointerId) return
          event.currentTarget.scrollLeft = pan.current.left - (event.clientX - pan.current.x)
          event.currentTarget.scrollTop = pan.current.top - (event.clientY - pan.current.y)
        }}
        onPointerUp={event => {
          if (pan.current?.pointerId === event.pointerId) pan.current = null
          if (!controlsHidden || event.pointerType !== 'touch' || (event.target as Element).closest('button,[role="button"]')) return
          const previous = lastTap.current
          if (previous && event.timeStamp - previous.time < 350 && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 32) {
            lastTap.current = null
            setControlsHidden(false)
          } else {
            lastTap.current = { time: event.timeStamp, x: event.clientX, y: event.clientY }
          }
        }}
        onPointerCancel={() => { lastTap.current = null; pan.current = null }}
        onDoubleClick={event => {
          if (controlsHidden && !(event.target as Element).closest('button,[role="button"]')) setControlsHidden(false)
        }}
        onLostPointerCapture={() => { pan.current = null }}
      >
        <div className="diagram-frame" style={{ width: diagram.width * graphScale, height: diagram.height * graphScale }}>
          <div className="diagram" style={{ width: diagram.width, height: diagram.height, transform: `scale(${graphScale})` }}>
            <svg className="wires" viewBox={`0 0 ${diagram.width} ${diagram.height}`} role="group" aria-label="Connections">
              {diagram.edges.map(edge => {
                const path = edge.path
                const count = activityMode === 'off' ? null : edgeCount(edge.from, edge.to, counts)
                const key = `${edge.from}:${edge.to}`
                const snapshotChange = snapshotMarks.edges.get(key)
                const dimmed = filterActive && !matchesOnDiagram.has(edge.from) && !matchesOnDiagram.has(edge.to)
                const isSelected = edge.from === activeEdge?.from && edge.to === activeEdge?.to
                const toggle = () => { setSelected(null); setSelectedEdge(isSelected ? null : { from: edge.from, to: edge.to }) }
                const fromName = graph.nodes.find(node => node.id === edge.from)!.name
                const toName = graph.nodes.find(node => node.id === edge.to)!.name
                return <g key={key} ref={element => { edgeButtons.current[key] = element }} className={`wire ${highlighted.has(key) ? 'active' : ''} ${dimmed ? 'is-dimmed' : ''} ${snapshotChange ? 'snapshot-changed' : ''} heat-${heatLevel(count ?? 0, settings)}`} role="button" tabIndex={0} aria-label={`${fromName} to ${toName}: ${edge.label}${snapshotChange ? `, ${snapshotChange} since ${snapshotResult?.kind === 'success' && snapshotResult.demo ? 'simulated demo snapshot' : 'snapshot'}` : ''}${dimmed ? ', outside current filter' : ''}`} aria-pressed={isSelected} onClick={toggle} onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle() }
                }}>
                  <path className="wire-base" d={path} />
                  <path className="wire-flow" d={path} />
                  <path className="wire-hit" d={path} />
                </g>
              })}
            </svg>
            {diagram.nodes.map(node => {
              const check = network.snapshot?.checks.find(item => item.nodeId === node.id)
              const snapshotChange = snapshotMarks.nodes.get(node.id)
              const leases = node.id === 'clients' && network.snapshot?.inventory.state === 'ready' ? network.snapshot.inventory.devices.length : null
              const badge = check ? `${network.mode === 'demo' ? 'Demo · ' : ''}${check.status === 'up' ? 'HTTP responding' : 'HTTP failed'}` : leases !== null ? `${network.mode === 'demo' ? 'Demo · ' : ''}${leases} leases` : null
              return <button key={node.id} ref={element => { nodeButtons.current[node.id] = element }} type="button" className={`node ${node.id === selected ? 'selected' : ''} ${filterActive && !matchesOnDiagram.has(node.id) ? 'is-dimmed' : ''} ${snapshotChange ? 'snapshot-changed' : ''} heat-${heatLevel(activityMode === 'off' ? 0 : nodeCount(node.id, counts) ?? 0, settings)}`} style={{ left: node.x, top: node.y, width: nodeWidth, height: nodeHeight, '--heat-glow': settings.glow / 100 } as CSSProperties} onClick={() => { setSelectedEdge(null); setSelected(node.id === selected ? null : node.id) }} aria-label={`${node.name}, ${node.description}${snapshotChange ? `, ${snapshotChange} since ${snapshotResult?.kind === 'success' && snapshotResult.demo ? 'simulated demo snapshot' : 'snapshot'}` : ''}${badge ? `, ${badge}` : ''}${filterActive ? matchesOnDiagram.has(node.id) ? ', matches current filter' : ', outside current filter' : ''}`} aria-pressed={node.id === selected} aria-controls="node-detail">
                <span className="node-icon" aria-hidden="true"><span>{node.name.slice(0, 1)}</span></span>
                <span className="node-copy"><span className="node-label">{node.label}</span><strong>{node.name}</strong><span className="node-description">{node.description}</span></span>
                {snapshotChange ? <span className="snapshot-marker">{snapshotResult?.kind === 'success' && snapshotResult.demo ? 'DEMO · ' : ''}{snapshotChange === 'added' ? 'NEW' : 'CHANGED'}</span> : <span className="node-indicator" aria-hidden="true" />}
                {badge && <span className={`network-badge ${check ? `check-${check.status}` : ''}`}>{badge}</span>}
              </button>
            })}
          </div>
        </div>
      </div>
      <div id="navigation-controls" className="navigation-controls" role="group" aria-label="Diagram controls" hidden={controlsHidden}>
        <button type="button" onClick={() => setZoom(value => Math.max(0.6, Math.round((value - 0.2) * 10) / 10))} disabled={zoom <= 0.6} aria-label="Zoom out">−</button>
        <button type="button" onClick={() => { setZoom(1); if (mapScroll.current) { mapScroll.current.scrollLeft = 0; mapScroll.current.scrollTop = 0 } }} aria-label="Fit diagram">Fit</button>
        <button type="button" onClick={() => setZoom(value => Math.min(2.4, Math.round((value + 0.2) * 10) / 10))} disabled={zoom >= 2.4} aria-label="Zoom in">+</button>
        <button type="button" onClick={() => { setSelected(null); setSelectedEdge(null); setCollapsed(!collapsed) }} aria-pressed={collapsed}>{collapsed ? 'Expand services' : 'Collapse services'}</button>
      </div>
      <div ref={atlasControls} id="atlas-controls" className="atlas-controls" hidden={controlsHidden}>
        <NetworkPanel {...network} focusNode={id => { const node = nodes.find(item => item.id === id); if (node) selectSearchResult(node) }} />
        <TrafficPanel mode={activityMode} counts={counts} status={activityStatus} observed={liveObserved} windowSeconds={settings.windowSeconds} offset={offset} focusNode={id => { const node = nodes.find(item => item.id === id); if (node) selectSearchResult(node) }} />
        <details ref={searchPanel} className="search-panel">
          <summary>Find &amp; layers{filterActive ? ` · ${matches.length} ${matches.length === 1 ? 'match' : 'matches'}` : ''}</summary>
          <label htmlFor="atlas-search">Find a component</label>
          <input id="atlas-search" type="search" value={query} autoComplete="off" placeholder="Name, hostname, or purpose" aria-describedby="search-status" onChange={event => setQuery(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' && matches.length) { event.preventDefault(); selectSearchResult(matches[0]) }
            if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); setQuery('') }
          }} />
          <label htmlFor="atlas-layer">Focus layer</label>
          <select id="atlas-layer" value={layer} onChange={event => setLayer(event.target.value as Layer | 'all')}>
            <option value="all">All layers</option>
            {layers.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
          <p id="search-status" role="status">{filterActive ? `${matches.length} ${matches.length === 1 ? 'component matches' : 'components match'}. Others are dimmed.` : 'All components shown.'}</p>
          {query.trim() && matches.length > 0 && <ul className="search-results" aria-label="Matching components">
            {matches.map(node => <li key={node.id}><button type="button" onClick={() => selectSearchResult(node)}><span>{node.name}</span><small>{layers.find(item => item.id === node.layer)?.label}</small></button></li>)}
          </ul>}
          {filterActive && <button className="settings-reset" type="button" onClick={() => { setQuery(''); setLayer('all') }}>Clear filters</button>}
        </details>
        <div className="control-row">
          <label htmlFor="activity-mode">Activity</label>
          <select id="activity-mode" value={activityMode} onChange={event => {
            const mode = event.target.value as ActivityMode
            setCounts(emptyCounts())
            setLiveObserved(false)
            setActivityStatus(mode === 'live' ? 'Connecting to activity collector' : 'Simulated requests')
            setActivityMode(mode)
          }}>
            <option value="off">Off</option>
            <option value="demo">Demo</option>
            <option value="live">Live</option>
          </select>
          <button className="motion-button" type="button" onClick={() => setPaused(!paused)} aria-pressed={paused}>{paused ? 'Resume motion' : 'Pause motion'}</button>
        </div>
        {activityMode !== 'off' && <div className="activity-legend">
          <span role="status">{activityStatus}</span>
          <span className="heat-key"><span><i /> Low 1–{settings.medium - 1}</span><span><i /> Medium {settings.medium}–{settings.high - 1}</span><span><i /> High {settings.high}+</span></span>
          <span>{offset ? `${offset}–${offset + settings.windowSeconds}s ago` : `Last ${settings.windowSeconds}s`} · heat is not health</span>
        </div>}
        <details className="heat-settings">
          <summary>Heat settings</summary>
          <label>Time window <select value={settings.windowSeconds} onChange={event => { setOffset(0); setSettings({ ...settings, windowSeconds: Number(event.target.value) as 10 | 30 | 60 }) }}><option value={10}>10 seconds</option><option value={30}>30 seconds</option><option value={60}>60 seconds</option></select></label>
          <label>History <input type="range" min="0" max={60 - settings.windowSeconds} step="10" value={offset} disabled={activityMode === 'off' || settings.windowSeconds === 60} onChange={event => setOffset(Number(event.target.value))} /><output>{offset}s</output></label>
          <label>Medium from <input type="range" min="2" max="10" value={settings.medium} onChange={event => { const medium = Number(event.target.value); setSettings({ ...settings, medium, high: Math.max(settings.high, medium + 1) }) }} /><output>{settings.medium}</output></label>
          <label>High from <input type="range" min={settings.medium + 1} max="20" value={settings.high} onChange={event => setSettings({ ...settings, high: Number(event.target.value) })} /><output>{settings.high}</output></label>
          <label>Demo speed <select value={settings.demoInterval} onChange={event => setSettings({ ...settings, demoInterval: Number(event.target.value) as 1000 | 2000 | 5000 })}><option value={1000}>Fast</option><option value={2000}>Normal</option><option value={5000}>Slow</option></select></label>
          <label>Glow <input type="range" min="0" max="100" step="10" value={settings.glow} onChange={event => setSettings({ ...settings, glow: Number(event.target.value) })} /><output>{settings.glow}%</output></label>
          <button type="button" className="settings-reset" onClick={() => setSettings(defaultSettings)}>Reset settings</button>
        </details>
        <details className="snapshot-settings">
          <summary>Architecture snapshots</summary>
          <p>Compare a saved architecture with the current diagram. This does not restore an old view or capture network activity. Files stay on this device.</p>
          <button type="button" className="settings-reset" onClick={() => {
            snapshotRequest.current++
            if (snapshotInput.current) snapshotInput.current.value = ''
            setSnapshotResult({ kind: 'success', file: '', demo: true, comparison: diffSnapshot(demoSnapshot()) })
          }}>Try demo comparison</button>
          <button type="button" className="settings-reset" onClick={() => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(currentSnapshot(), null, 2)], { type: 'application/json' }))
            const link = document.createElement('a')
            link.href = url
            link.download = 'holonet-atlas-snapshot.json'
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
          }}>Save snapshot</button>
          <label className="snapshot-file">Compare snapshot <input ref={snapshotInput} type="file" accept=".json,application/json" onClick={event => { event.currentTarget.value = '' }} onChange={async event => {
            const file = event.currentTarget.files?.[0]
            if (!file) return
            const request = ++snapshotRequest.current
            setSnapshotResult({ kind: 'loading', file: file.name })
            try {
              if (file.size > 262144) throw new Error('Snapshot is too large')
              const comparison = diffSnapshot(parseSnapshot(await file.text()))
              if (request === snapshotRequest.current) setSnapshotResult({ kind: 'success', file: file.name, comparison })
            } catch (error) {
              if (request === snapshotRequest.current) setSnapshotResult({ kind: 'error', file: file.name, message: error instanceof Error && error.message === 'Snapshot is too large' ? 'Snapshot is too large (maximum 256 KB).' : 'Invalid or unsupported snapshot file.' })
            }
          }} /></label>
          <div ref={snapshotResults} className="snapshot-results">
            <div role="status" aria-atomic="true">
              {snapshotResult && <><strong>{snapshotResult.kind === 'success' && snapshotResult.demo ? 'Demo comparison · simulated' : `${snapshotResult.kind === 'loading' ? 'Comparing' : snapshotResult.kind === 'error' ? 'Could not compare' : 'Compared'}: ${snapshotResult.file}`}</strong>
                {snapshotResult.kind === 'success' && snapshotResult.demo && <p>These are made-up changes, not your actual history.</p>}
                <p>{snapshotResult.kind === 'loading' ? 'Reading snapshot…' : snapshotResult.kind === 'error' ? snapshotResult.message : snapshotResult.comparison.changes.length === 0 ? 'No architecture changes.' : `${snapshotResult.comparison.changes.length} ${snapshotResult.comparison.changes.length === 1 ? 'difference' : 'differences'} found. ${snapshotResult.comparison.nodes.length || snapshotResult.comparison.connections.length ? 'Current items are highlighted on the diagram.' : 'Removed items are listed below.'}`}</p>
              </>}
            </div>
            {snapshotResult?.kind === 'success' && snapshotResult.comparison.changes.length > 0 && <ul>{snapshotResult.comparison.changes.map(change => <li key={change}>{change}</li>)}</ul>}
            {snapshotResult && <button type="button" className="settings-reset" onClick={() => { snapshotRequest.current++; if (snapshotInput.current) snapshotInput.current.value = ''; setSnapshotResult(null) }}>Clear comparison</button>}
          </div>
        </details>
      </div>
      <button type="button" className="controls-toggle" hidden={controlsHidden} aria-controls="navigation-controls atlas-controls" aria-expanded={!controlsHidden} aria-keyshortcuts="H" title="Press H or double-click the background to restore controls" onClick={() => {
        setSelected(null)
        setSelectedEdge(null)
        mapScroll.current?.focus({ preventScroll: true })
        setControlsHidden(true)
      }}>
        Hide controls <kbd>H</kbd><span className="touch-hint">Double-tap background to restore</span>
      </button>
      <aside ref={detail} id="node-detail" className={`detail ${active || activeEdge ? 'is-visible' : ''}`} style={detailPosition ? { left: detailPosition.x, top: detailPosition.y, right: 'auto', bottom: 'auto' } : undefined} aria-live="polite" aria-atomic="true">
        {(active || activeEdge) && <>
          <button
            type="button"
            className="detail-handle"
            aria-label="Move details: drag or use arrow keys; hold Shift for larger steps"
            onPointerDown={event => {
              if (event.button !== 0 || !detail.current) return
              const rect = detail.current.getBoundingClientRect()
              drag.current = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={event => {
              if (drag.current?.pointerId !== event.pointerId || !viewport.current) return
              const bounds = viewport.current.getBoundingClientRect()
              moveDetail(event.clientX - bounds.left - drag.current.offsetX, event.clientY - bounds.top - drag.current.offsetY)
            }}
            onPointerUp={event => {
              if (drag.current?.pointerId === event.pointerId) drag.current = null
            }}
            onLostPointerCapture={() => { drag.current = null }}
            onKeyDown={event => {
              const direction: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
              const delta = direction[event.key]
              if (!delta || !detail.current || !viewport.current) return
              event.preventDefault()
              const panel = detail.current.getBoundingClientRect()
              const bounds = viewport.current.getBoundingClientRect()
              const step = event.shiftKey ? 50 : 10
              moveDetail(panel.left - bounds.left + delta[0] * step, panel.top - bounds.top + delta[1] * step)
            }}
          >⠿ <span>MOVE DETAILS</span></button>
          <button type="button" className="detail-close" onClick={closeDetail} aria-label="Close node details">×</button>
          <p className="panel-kicker">{active?.label ?? 'CONNECTION'}</p>
          <h2>{active?.name ?? activeEdge?.label}</h2>
          <p>{active?.detail ?? `${graph.nodes.find(node => node.id === activeEdge?.from)?.name} → ${graph.nodes.find(node => node.id === activeEdge?.to)?.name}`}</p>
          {active && <><p className="panel-kicker detail-heading">CONNECTIONS</p>
            <div className="detail-links">{related.map(edge => <span key={`${edge.from}-${edge.to}`}>{edge.label}</span>)}</div></>}
          {activityMode !== 'off' && <p className="detail-disclaimer">
            {activityMode === 'live' && !liveObserved ? 'Activity for this period is not available.' : (active ? nodeCount(active.id, counts) : edgeCount(activeEdge!.from, activeEdge!.to, counts)) === null ? 'No request data for this part of the diagram.' : `${activityMode === 'demo' ? 'Simulated' : 'Reported'} completed requests: ${active ? nodeCount(active.id, counts) : edgeCount(activeEdge!.from, activeEdge!.to, counts)}`}
          </p>}
          <p className="detail-disclaimer">Architecture is illustrative; activity does not indicate health.</p>
        </>}
      </aside>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
