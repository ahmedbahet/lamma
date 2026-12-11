# Lamma foundation

## Local start

Use Node 24, pnpm 11.25.0 and Docker Compose v2. From the repository root run the following commands in order. Run `pnpm env:local` only on a new checkout. It creates a private, ignored .env and refuses to overwrite one.

```sh
pnpm install --frozen-lockfile
pnpm env:local
docker compose up -d
docker compose up --wait postgres redis-cache redis-queue
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open [the web shell](http://127.0.0.1:3000). Each process exposes a public, non-cached liveness probe at `/health`. From a stopped workspace, `pnpm test:health` starts the same dev command, probes all nine processes and stops them. It uses the standard development ports.

| Process | Port | Responsibility |
| --- | ---: | --- |
| web, admin | 3000, 3001 | Next.js user shell and staff boundary |
| api | 4000 | NestJS domain modules under `/api/v1` |
| realtime, game-runtime | 4001, 4002 | Future socket and authoritative game processes |
| worker | 4003 | Transactional outbox and BullMQ delivery |
| media-worker, scheduler, auth-gateway | 4004–4006 | Media, scheduling and verification boundaries |

## Data and trust

PostgreSQL holds durable state. Each business write and its outbox row belong in one transaction. The worker polls pending foundation events, validates the envelope and uses its UUIDv7 as the BullMQ job ID. A conditional update and unique receipt commit together. A lost acknowledgement can trigger a retry, but only the first transaction records the effect. Redis cache and queues use distinct instances. Pending rows allow queue reconstruction. After four failed attempts inspect the foundation dead-letter queue and the retained failed job before retrying.

The browser sends intents. Future resource access goes through the object policy and future server writes validate Zod payloads. Regenerate the health contract with `pnpm --filter @lamma/api-client generate`. Logs accept operational codes and a small allowlist of metadata. Local providers are rejected in production. Dating, payments, calls and voice rooms default off. Placeholder routes grant no capabilities. The service worker has no fetch handler or response cache.

## Verification

Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration` and `pnpm build`. Integration requires the migrated local database and queue. Run `pnpm test:e2e` with port 3000 free. It uses installed Edge on Windows and Playwright Chromium elsewhere. Install the latter with `pnpm exec playwright install chromium`. Stop infrastructure with `docker compose down` to preserve the volumes.
