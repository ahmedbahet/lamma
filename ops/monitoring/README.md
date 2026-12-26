# Private monitoring
Use a different stack and private telemetry network per environment. Provision the trace store, PostgreSQL exporter and node exporter privately. Grafana has no host binding. Restrict access to operations staff.
Set OTEL_EXPORTER_OTLP_ENDPOINT to http://collector:4318 and supply SENTRY_DSN through the service's secret manager. Both integrations default off.
The Node preloader sends OTLP/HTTP JSON, cumulative histograms and bounded spans. Only fixed service, route category and response class leave the process. Sentry receives at most one generic 5xx event per ten seconds per process.
Dashboards show HTTP outcomes and latency per domain. A successful HTTP status does not establish domain success. Missing exporter series mean unknown. Worker operations, socket events, business counters, replication and host data require further instrumentation or exporters.
Alert on sustained p95 above 300 ms, missing targets or errors consuming the 99.9% budget. Stop rollout and inspect private traces. Never enable payload capture.

## Private availability checks

Use the environment's private application network for `TELEMETRY_NETWORK` so the Compose names `web`, `api` and `realtime` resolve there. Keep port 9115 unpublished. Every 15 seconds Prometheus scrapes the exporter, which checks each service's `/health` concurrently with a two-second deadline. A 200 response must identify the expected service with status `ok`. Redirects, invalid responses and unreachable services score zero. The `core` sample is one only when all three checks pass together.

The platform dashboard shows the percentage of successful samples retained within the last 30 days. Inspect the exporter scrape panel for missing observations. Monitoring downtime is unknown. These checks measure private HTTP liveness only. Public reachability, database readiness, socket delivery and the monthly 99.9% target require separate evidence. For a local synthetic test, run `node --test scripts/test-availability.mjs`.

## Social-room audio quality

The Rooms panels summarize client reports from connected social-room members. Calls and dating are excluded. Every 30 seconds the client checks up to 12 unmuted remote audio tracks. It reports the largest sampled jitter across those tracks in milliseconds and the fraction of lost packets across comparable inbound streams since the previous sample, in basis points (100 = 1%). The API uses the room ID for authorization and exports only numeric histograms. No peer IDs, stream IDs, media or raw WebRTC reports are exported.

The API estimates network MOS only when each contributing stream has a fresh round-trip measurement on the same selected ICE pair as its previous sample. See the [model and limits](../../docs/decisions/0042-room-quality.md). A missing score means unknown. A connected client can report visible participant count alone during silence, including itself and excluding other rooms.

Each quality panel shows a five-minute mean weighted equally by qualifying report. Client-reported occupancy overrepresents larger rooms and cannot establish unique attendance. These estimates are unsuitable for enforcement.
