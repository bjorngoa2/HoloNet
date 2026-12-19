import { nodes } from './data'
import { services } from './activity'
import { activityHosts } from './activity-hosts'
import type { ActivityMode, Counts } from './activity'

export function TrafficPanel({ mode, counts, status, observed, windowSeconds, offset, focusNode }: { mode: ActivityMode, counts: Counts, status: string, observed: boolean, windowSeconds: number, offset: number, focusNode: (id: string) => void }) {
  const available = mode === 'demo' || (mode === 'live' && observed)
  return <details className="network-settings traffic-settings">
    <summary>Observed proxy requests</summary>
    <p>{mode === 'off' ? 'Turn on Activity to view requests.' : status}</p>
    {available && <p>{offset ? `${offset}–${offset + windowSeconds} seconds ago` : `Last ${windowSeconds} seconds`}</p>}
    {available && <ul>
      {services.map(service => {
        const node = nodes.find(item => item.id === service)
        return <li key={service}>
          <button type="button" className="network-link" onClick={() => focusNode(service)}>{node?.name ?? service}</button>
          <span>Nginx server name: {activityHosts[service]}</span>
          <span>{counts[service]} completed requests{mode === 'demo' ? ' · simulated' : ''}</span>
        </li>
      })}
    </ul>}
    <p>Hostname logs do not prove upstream delivery, DNS activity, or client identity. Diagram paths are illustrative.</p>
  </details>
}
