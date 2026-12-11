# AGENTS.md — Lamma (لَمّة)

Egyptian-first social entertainment platform: real-time multiplayer games, chats and calls, voice rooms, stories, friendships and communities, opt-in dating, battles, rewards, store and subscriptions. Full production scope.

- Product source of truth: `docs/spec/` (split from `docs/PRODUCT_SPEC.md` in P00).
- Build plan: `docs/phases/`. Progress, defects and blockers: `docs/STATUS.md`.
- Decisions not covered by the spec: `docs/decisions/NNNN-title.md` (5–10 lines each).

## How to work here

- Run or resume a phase with the `lamma-phase` skill. One phase per session.
- Read only what the task needs: this file, `docs/STATUS.md`, the current phase file, and the spec files that phase lists. Never read the whole spec or scan the whole repo.
- Commit after every completed step (`P07.3: <summary>`). An interrupted session must lose at most one step.
- Use quiet flags (`--silent`, `--reporter=dot`, `-q`), keep exit codes and real errors. Summarize failures in one line; never paste long logs back into context.
- Run the narrowest test first; the full suites only at the end of a phase.
- No refactors, renames or reformatting outside the task. No new dependency without a one-line reason in the step summary.
- If a phase file and the spec disagree, the phase file wins; log the conflict in `docs/STATUS.md`. If both are silent, pick the simplest option that keeps the invariants below and record it in `docs/decisions/`.

## Stack (exact versions pinned in the lockfile)

- pnpm workspaces + Turborepo, TypeScript strict, Node.js LTS.
- `apps/web`, `apps/admin`: Next.js (App Router) + React, Tailwind CSS, customized shadcn/ui, Motion, Zustand, TanStack Query, React Hook Form.
- `apps/api`: NestJS REST under `/api/v1`. `apps/realtime`: Socket.IO + Redis adapter. `apps/game-runtime`: authoritative matches. `apps/worker`, `apps/media-worker`, `apps/scheduler`: BullMQ jobs. `apps/auth-gateway`: verification providers.
- PostgreSQL + Prisma (`packages/database`). Redis for cache/presence; a separate Redis for BullMQ queues.
- Zod schemas in `packages/validation`, shared by REST, sockets and forms; OpenAPI generated from them.
- S3-compatible storage (MinIO locally), Sharp, FFmpeg. LiveKit for voice/video.
- Argon2id, Vitest, Playwright, k6, Docker Compose, Caddy, OpenTelemetry, Sentry.

## Commands

```
pnpm install
docker compose up -d                       # postgres, redis x2, minio, mailpit, livekit
pnpm db:generate && pnpm db:migrate && pnpm db:seed
pnpm dev
pnpm lint && pnpm typecheck
pnpm --filter <package> test -- <path>     # narrow, while iterating
pnpm test                                  # all unit tests
pnpm test:integration                      # needs docker services
pnpm test:e2e                              # Playwright
pnpm build
```

A step is done when lint, typecheck and its relevant tests pass. A phase is done when lint, typecheck, unit and integration suites pass and `pnpm build` succeeds. Never report a test as passing unless it ran.

## Architecture invariants

- Modular monolith. Business modules live in `apps/api/src/<module>`; other apps are process boundaries that share packages.
- PostgreSQL is the source of truth. Redis holds only data that can be lost or rebuilt.
- Server-authoritative: game state, timers, scores, ratings, rewards, balances, matches, permissions. Clients send intents only.
- Critical writes use transactions, unique constraints and idempotency keys: messages, game actions, results, rewards, wallet, payments, matches, crushes.
- Cross-module side effects go through the transactional outbox (`outbox_events`) and the worker publisher. No module writes another module's tables.
- Every REST and socket payload is validated with a Zod schema. Real-time messages use `EventEnvelope` from `packages/event-contracts`.
- Every resource access passes an object-level check in `packages/permissions`. Blocks are enforced there for messages, calls, invites, discovery, dating, crushes, stories and profiles.
- IDs UUIDv7. Times `timestamptz` in UTC. Money in integer minor units. Virtual balances are integers.
- Media: presigned upload → quarantine → validate, scan, strip EXIF → variants → READY. Signed URLs expire with access rights.
- Feature flags in `packages/config`. `dating`, `payments`, `calls` and `voice_rooms` default OFF in production until the external approvals are recorded in `docs/STATUS.md`.

## Security and privacy invariants

- No secrets in code; keep `.env.example` current. Mock providers (verification, payments, age assurance, email) refuse to boot when `NODE_ENV=production`.
- HttpOnly secure cookies, CSRF protection, session rotation and revocation. Sockets authenticate on connect and are disconnected on revocation.
- Never log message contents, verification codes, tokens, phone numbers, dating data or crush targets. The logger in `packages/observability` redacts by default.
- Rate limits use account, session and device signals, never IP alone (Egyptian carriers share IPs).
- Unreciprocated crushes, private chats, hidden profiles and dating activity never appear in search, feeds, notification previews or other users' API responses.
- Staff access is role-scoped, MFA-protected and audited. No default staff access to private messages.

## UI rules

- `ar-EG` is the default locale and RTL; English is LTR. All strings come from `packages/localization`; no inline text.
- Logical Tailwind utilities only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`). User text uses `dir="auto"` or `<bdi>`.
- Every screen has loading, empty, error-with-retry, offline and success states. Touch targets ≥ 44px. Respect reduced motion. WCAG 2.2 AA.
- Tokens from `packages/design-tokens` (dark default). Cairo for Arabic, Inter for English, with system fallbacks.
- `/join/[token]` is the lean guest route: minimal JS, no heavy providers, first answer within 30 seconds on a slow Android phone.

## Analytics

Use `track()` from `packages/analytics` with names from `packages/event-contracts`. Never inline event names. Never put message content, crush targets or dating preferences in events.

## Definition of done (every feature)

Wired to real backend operations, persisted, authorized, validated, error-handled, localized in ar-EG and en, covered by unit and integration tests (plus e2e for user journeys), and recorded in `docs/STATUS.md`.
