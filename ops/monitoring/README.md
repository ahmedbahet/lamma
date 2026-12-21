# Private monitoring
Use a different stack and private telemetry network per environment. Provision the trace store, PostgreSQL exporter and node exporter privately. Grafana has no host binding. Restrict access to operations staff.
Set OTEL_EXPORTER_OTLP_ENDPOINT to http://collector:4318 and supply SENTRY_DSN through the service's secret manager. Both integrations default off.
The Node preloader sends OTLP/HTTP JSON, cumulative histograms and bounded spans. Only fixed service, route category and response class leave the process. Sentry receives at most one generic 5xx event per ten seconds per process.
Dashboards show HTTP outcomes and latency per domain. A successful HTTP status does not establish domain success. Missing exporter series mean unknown. Worker operations, socket events, business counters, replication and host data require further instrumentation or exporters.
Alert on sustained p95 above 300 ms, missing targets or errors consuming the 99.9% budget. Stop rollout and inspect private traces. Never enable payload capture.
