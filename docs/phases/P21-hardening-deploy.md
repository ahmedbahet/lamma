# P21 — Production hardening and deployment
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P20
Spec: 25; 28; 31; 32; 33; 38 §38.3
Skills: lamma-backend-module

## Steps
1. Security pass against OWASP ASVS L2 areas in §25.1: CSP, headers, CSRF, cookie flags, dependency scanning in CI, secret scanning, field-level encryption for phone identifiers.
2. Observability: OpenTelemetry traces and metrics in every app, Prometheus + Grafana dashboards from §32.1, Sentry, log redaction tests.
3. `compose.production.yaml`, Caddy config with HTTPS and WebSockets, separate staging config, migrations as a release step.
4. CI/CD: build versioned images, deploy to staging, run e2e, manual production approval, rollback script.
5. Backups: Postgres PITR + daily dumps, storage versioning, restore script and a restore test.
6. PWA: install prompt, offline fallback page, push; accessibility pass (axe in Playwright) on the main screens.
7. k6 load tests for games, chat and API at the §29 planning numbers; record results in `docs/STATUS.md`.

## Acceptance
- Restore from backup succeeds in a scripted test.
- Load test results and any bottlenecks recorded.
- No critical or high findings left open from dependency and secret scans.
