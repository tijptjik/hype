# Local development startup

`bun run dev` uses local D1 with remote R2 buckets and the shared preview routing
service. Wrangler creates a temporary Cloudflare preview session for those remote
bindings before Vite can start. A failure from `/workers/scripts/hype/edge-preview`
therefore stops startup before the app serves requests.

If Cloudflare preview sessions are unavailable, start the app with simulated bindings:

```sh
bun run dev:offline
```

This selects `cloudflare.resources.local.jsonc` and disables remote binding sessions. It
retains the existing local D1 and local R2 persistence. Remote bucket contents are
unavailable; local image data must already exist in local R2. Shared routing is
unavailable unless a matching local routing Worker is running. External HTTP APIs and
maps still require their usual connectivity and configuration, so this is a fallback for
binding startup failures rather than a guarantee of offline functionality.

`bun run dev:local` only simulates R2; it still uses the remote routing service and
requires a Cloudflare preview session. Return to `bun run dev` when remote bindings are
available again. The fallback does not change deployment configuration.

## Local helpers

Restart an existing managed app server once to pick up these changes. A repeated
`bun run dev` reuses a compatible running server and does not retrofit helpers. Local
dev, offline and agent sessions start the following helpers inside the managed server
scope. Builds, CI, static and hosted environment launches skip them.

- **Assets.** The first session checks `http://127.0.0.1:8790/health` and reuses an
  independent local worker. On a free port it starts the equivalent of
  `bun run dev:asset-service:simulated` for `assets.hype.localhost`. This worker reads
  local R2 under `.wrangler/state/asset-service`. It does not mirror missing images. An
  existing independently launched worker retains its own binding mode. The helper
  retries after 15 seconds if the worker exits.
- **Divisions.** Each local D1 mirror gets one check immediately and five minutes after
  each completed check. Empty and deferred queues make no API requests. Due jobs use the
  existing release, lease, transactional writes and retry rules. A check starts at most
  ten batches of ten jobs, with a one-minute window to start batches. There are no
  automatic migrations, backups or catalogue rebuilds. Prepare a fresh mirror first. Set
  `SAANSEOI_API_KEY` in the environment or `.dev.vars` for local Atlas. Existing
  `VITE_SAANSEOI_API_KEY` is supported as a fallback. Keep new server credentials out of
  client variables. `SAANSEOI_BASE_URL` defaults to `http://api.atlas.localhost`. Only
  that hostname or loopback is accepted. Failed checks leave the app running.

The server launcher uses separate user runtime locks for port 8790 and each resolved
database state directory. When the owner exits, a waiting dev session takes over. Allow
a short restart for a dev-owned asset worker. Closing the last session stops its helpers
and leaves independently started workers running.
