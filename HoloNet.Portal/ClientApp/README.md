# React + TypeScript + Vite

## System atlas

Run `bun run dev --host 127.0.0.1 --port 5175` and open `http://127.0.0.1:5175/atlas.html`.
The atlas is a standalone, illustrative view; it does not connect to the Portal API.
Its curated nodes, descriptions, groups, and connections are in `src/atlas/data.ts`; positions and routes are calculated automatically.
Update them when the architecture changes, checking `docker-compose.yml` and `nginx/nginx.conf` as sources.
The atlas and Portal are separate entries in the production build.
Use the diagram controls to zoom, fit, pan, or collapse the service group.
Open **Find & layers** to search components or focus a layer; unrelated components remain visible but dimmed.
Selecting a search result opens its details and expands its group if necessary.
Press `H` to hide or restore the controls.
On touch devices, double-tap the background to restore them.
Selecting a node or connection highlights its connected upstream and downstream paths.
Architecture snapshots can be saved and compared locally; they describe the curated map, not live devices, activity, layout or historical state.
Selecting a snapshot compares it with the current architecture and highlights added or changed current components and connections; removed items appear in the results list.
It does not restore an older diagram. Use **Clear comparison** to remove the highlights.
Use **Try demo comparison** to see a simulated example without changing the architecture or saving a file.

### Network inventory, resolution, and checks

Open **Network inventory & checks** for a separate Off / Demo / Live selector.
Demo data is simulated; it does not require the Portal, collector, or network access.
Device counts are DHCP leases, not proof that devices are currently online.
HTTP results describe only the configured request, not the overall health of a service.
Network badges on the diagram are independent of activity heat.

Live mode requires the optional network collector. Create a JSON file outside the repository, for example:

```json
{
  "leaseFile": "/absolute/path/to/dnsmasq.leases",
  "intervalSeconds": 30,
  "checks": [
    { "nodeId": "video", "name": "Video", "url": "http://127.0.0.1:8000/" }
  ],
  "dns": [
    { "nodeId": "video", "hostname": "video.example.test", "expectedAddresses": ["192.0.2.10"] }
  ]
}
```

Replace the example path and endpoint with your own; omit `leaseFile` or use `null` to disable inventory, and use an empty `checks` array to disable HTTP checks.
Configure up to 20 explicit hostnames in `dns`, or omit the array to disable lookups.
For each hostname, optionally configure the complete set of expected IPv4/IPv6 addresses; missing or extra results are marked unexpected.
The collector periodically uses the operating system's resolver, which may consult hosts files or caches. A failed lookup does not distinguish an absent record from a resolver or network failure.
These lookups do not observe client DNS traffic. Results link to the configured atlas node; that association is configured, not discovered.
Windows paths in JSON need escaped backslashes. The lease source must be a readable **dnsmasq lease file**; other DHCP formats are not supported.
Only unexpired leases (or leases without expiry) are listed. A lease contains an expiry, not a last-seen timestamp.
The collector does not scan the network or connect to a router automatically; check URLs are explicitly configured, limited to 20, and must use HTTP(S) without embedded credentials.
The `nodeId` must match a curated atlas node, with at most one check per node.
Requests are GETs, sent when the collector starts and after each configured interval (10–3600 seconds), with a four-second timeout and no redirect following.
HTTP 2xx/3xx means “responding”; other responses or request errors mean “failed.” Choose endpoints safe for repeated GET requests.

The collector compares successive successful lease snapshots and records lease appearances, removals and address changes, plus resolution and HTTP status changes.
Lease identity is best-effort, based on the dnsmasq hardware and client identifiers; duplicate or missing identifiers can cause appearances and removals instead of address changes.
The first successful observation establishes a baseline. Lease-source failures do not produce removal events; changes are detected when the source becomes available again.
Events are observations, not proof of device presence or topology changes. Up to 100 are kept in memory and cleared when the collector restarts; changes while it is stopped cannot be detected.

Run `bun run tools/atlas-network.ts /absolute/path/to/your-config.json` from this directory, then select **Live**.
The collector listens on `127.0.0.1:9418`, reads leases locally, and keeps results and changes in memory.
Its response includes configured hostnames, names, IP addresses, lease expiry, check results, and change descriptions—not MAC addresses, client IDs or configured URLs.
These details are sensitive to anyone who can access the collector or atlas dev server; keep both on loopback.
The dev server proxies `/atlas-network` to the collector. Set `ATLAS_NETWORK_URL` before starting Vite if the collector is forwarded to a different local address; do not expose it publicly.
If the collector or lease file cannot be read, the atlas reports unavailable rather than showing demo data.
Stop the collector to stop its HTTP checks.

### Activity heatmap

Demo mode is simulated and needs no backend.
The Activity menu also offers Off and Live modes.
Heat settings control the time window, thresholds, demo speed, and glow, and are saved locally in the browser.
Heat represents completed requests, including unsuccessful responses, not service health or unique users.
**Observed proxy requests** shows counts by Nginx `server_name`, linked to the illustrative diagram.
Those completed requests include unsuccessful responses; the log does not prove upstream delivery, identify clients, or observe DNS, storage, or direct service traffic.
Heat on related diagram edges is an illustration of those hostname counts, not a measured end-to-end path.

To opt into live activity, use the additional Compose file from the repository root:

```bash
docker compose -f docker-compose.yml -f docker-compose.atlas.yml up -d --no-deps --force-recreate nginx
```

This recreates Nginx and briefly interrupts traffic.
The optional log adds only the configured Nginx server name; normal Nginx access logs are unchanged.
Then run the collector on the Docker host from this directory, supplying the Nginx container name if it differs:

```bash
bun run tools/atlas-activity.ts holonet-nginx-1
```

The collector listens only on `127.0.0.1:9417`, reads new Docker logs while running, and keeps aggregate counts in memory for at most 60 seconds.
It does not retain request paths, client addresses, or individual events.
The recognized server names are defined in `src/atlas/activity-hosts.ts` and must match the Nginx configuration.
The history slider explores that rolling minute; periods before the collector started are marked as partial or unavailable.
The atlas dev server proxies `/atlas-activity` to the collector.
If the atlas runs on another machine, forward port 9417 over SSH or set `ATLAS_ACTIVITY_URL` on the machine running Vite; do not expose the collector publicly.
If the collector or log stream is unavailable, Live mode reports that rather than showing demo data.
Until the first recognized request, the collector cannot verify that optional logging is enabled.
To disable collection, stop the collector and recreate Nginx without the additional Compose file.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
