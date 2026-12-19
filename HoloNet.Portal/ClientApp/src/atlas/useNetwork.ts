import { useEffect, useState } from 'react'
import { demoNetwork, parseNetwork } from './network'
import type { NetworkMode, NetworkSnapshot } from './network'

export function useNetwork() {
  const [mode, updateMode] = useState<NetworkMode>('demo')
  const [live, setLive] = useState<NetworkSnapshot | null>(null)
  const [message, setMessage] = useState('Connecting to network collector')
  useEffect(() => {
    if (mode !== 'live') return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const controller = new AbortController()
    const poll = async () => {
      try {
        const response = await fetch('/atlas-network', { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]) })
        if (!response.ok) throw new Error('Collector unavailable')
        const snapshot = parseNetwork(await response.json())
        if (!stopped) { setLive(snapshot); setMessage('Live collector') }
      } catch {
        if (!stopped) { setLive(null); setMessage('Collector unavailable') }
      }
      if (!stopped) timer = setTimeout(poll, 10000)
    }
    setLive(null)
    setMessage('Connecting to network collector')
    void poll()
    return () => { stopped = true; controller.abort(); clearTimeout(timer) }
  }, [mode])
  function setMode(next: NetworkMode) {
    if (next === mode) return
    setLive(null)
    setMessage('Connecting to network collector')
    updateMode(next)
  }
  return { mode, setMode, snapshot: mode === 'demo' ? demoNetwork : mode === 'live' ? live : null, message }
}
