import type { NetworkMode, NetworkSnapshot } from './network'
import { resolutionStatus } from './network'

export function NetworkPanel({ mode, setMode, snapshot, message, focusNode }: { mode: NetworkMode, setMode: (mode: NetworkMode) => void, snapshot: NetworkSnapshot | null, message: string, focusNode: (id: string) => void }) {
  return <details className="network-settings">
    <summary>Network inventory &amp; checks</summary>
    <label htmlFor="network-mode">Network data</label>
    <select id="network-mode" value={mode} onChange={event => setMode(event.target.value as NetworkMode)}>
      <option value="off">Off</option><option value="demo">Demo</option><option value="live">Live</option>
    </select>
    <p role="status">{mode === 'demo' ? 'Simulated devices and checks' : mode === 'live' ? message : 'Network data is off'}</p>
    {snapshot && <>
      <p className="network-heading">Devices · {snapshot.inventory.state === 'ready' ? snapshot.inventory.devices.length : snapshot.inventory.state === 'unavailable' ? 'source unavailable' : 'not configured'}</p>
      {snapshot.inventory.state === 'ready' && (snapshot.inventory.devices.length === 0 ? <p>No active leases reported.</p> : <ul>
        {snapshot.inventory.devices.map((device, index) => <li key={`${device.address}-${index}`}><strong>{device.name}</strong><span>{device.address}</span>{mode === 'live' && <small>{device.expiresAt === null ? 'No expiry reported' : `Lease expires ${new Date(device.expiresAt).toLocaleString()}`}</small>}</li>)}
      </ul>)}
      <p className="network-heading">HTTP checks · {snapshot.checks.length}</p>
      {snapshot.checks.length === 0 ? <p>No completed checks reported.</p> : <ul>
        {snapshot.checks.map(check => <li key={check.nodeId}><strong>{check.name} <span className={`check-${check.status}`}>{check.status === 'up' ? 'Responding' : 'Failed'}</span></strong><span>{check.httpStatus === null ? 'No HTTP response' : `HTTP ${check.httpStatus}`} · {check.durationMs} ms</span>{mode === 'live' && <small>Checked {new Date(check.checkedAt).toLocaleTimeString()}</small>}</li>)}
      </ul>}
      <p>DHCP leases are not presence; HTTP checks are not overall health.</p>
      <details className="network-subsection">
        <summary>Hostname resolution · {snapshot.resolutions.length}</summary>
        <p>System resolver results, not observed client DNS traffic.</p>
        {snapshot.resolutions.length === 0 ? <p>No completed lookups reported.</p> : <ul>
          {snapshot.resolutions.map(record => {
            const status = resolutionStatus(record)
            return <li key={record.hostname}><button type="button" className="network-link" onClick={() => focusNode(record.nodeId)}>{record.hostname}</button>
              <span className={status === 'failed' || status === 'unexpected' ? 'check-down' : 'check-up'}>{status === 'failed' ? 'Lookup failed' : status === 'unexpected' ? 'Unexpected addresses' : status === 'matching' ? 'Matches expected' : 'Resolved'}</span>
              <span>{record.addresses.length ? record.addresses.join(', ') : 'No addresses returned'}</span>
              {record.expectedAddresses.length > 0 && <small>Expected: {record.expectedAddresses.join(', ')}</small>}
              {mode === 'live' && <small>Checked {new Date(record.checkedAt).toLocaleTimeString()}</small>}
            </li>
          })}
        </ul>}
      </details>
      <details className="network-subsection">
        <summary>Observed changes · {snapshot.changes.length}</summary>
        <p>{mode === 'demo' ? 'Simulated examples.' : 'Since collector start; baselines begin with the first successful observation.'}</p>
        {snapshot.changes.length === 0 ? <p>No changes recorded.</p> : <ul>
          {snapshot.changes.map((change, index) => <li key={`${change.time}-${index}`}><span>{change.message}</span>{mode === 'live' && <small>Detected {new Date(change.time).toLocaleString()}</small>}</li>)}
        </ul>}
      </details>
    </>}
  </details>
}
