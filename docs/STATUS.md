# Lamma build status

Current phase: P00

Statuses: TODO · IN_PROGRESS · DONE · DONE_WITH_ISSUES · BLOCKED

## Phases

| Phase | Title | Status | Notes |
|---|---|---|---|
| P00 | Foundation and contracts | IN_PROGRESS | Steps 1–9 pushed. [PR #1](https://github.com/ahmedbahet/lamma/pull/1) is running clean checkout verification. |
| P01 | Authentication and accounts | TODO | |
| P02 | Permissions, profiles, media | TODO | |
| P03 | Real-time backbone, notifications | TODO | |
| P04 | Game engine, runtime, rooms | TODO | |
| P05 | Trivia, Who Knows Me, guest join, sharing | TODO | |
| P06 | Games A: question games | TODO | |
| P07 | Games B: social games | TODO | |
| P08 | Games C: board and skill games | TODO | |
| P09 | Games D: Impostor, Draw & Guess, Egyptian Challenge, Quick Play | TODO | |
| P10 | Friendships, discovery, communities, search | TODO | |
| P11 | Messaging core | TODO | |
| P12 | Chat media, voice notes, search | TODO | |
| P13 | Stories, home feed | TODO | |
| P14 | Social rooms and calls | TODO | |
| P15 | Battles and tournaments | TODO | |
| P16 | XP, wallet, store | TODO | |
| P17 | Payments and Lamma Plus | TODO | |
| P18 | Dating and crushes | TODO | |
| P19 | Safety, support, settings, privacy | TODO | |
| P20 | Admin control center | TODO | |
| P21 | Hardening and deployment | TODO | |
| P22 | Integration and acceptance | TODO | |

## Current phase

- [x] 1. Split `docs/PRODUCT_SPEC.md` into `docs/spec/NN-<slug>.md`, one file per top-level numbered section (01–42), content unchanged. Write `docs/spec/INDEX.md` (one line per file). — Reassembled all 42 indexed sections byte-for-byte, including the preamble in 01.
- [x] 2. Monorepo: pnpm workspace, `turbo.json`, strict base `tsconfig`, ESLint + Prettier, `.nvmrc`, root scripts matching the AGENTS.md commands. — Added pnpm/Turbo orchestration, TypeScript, ESLint, Prettier, tsx, Vitest and Playwright for builds and verification. Command test, lint and types passed.
- [x] 3. App skeletons with a `/health` endpoint and Zod-validated env config that fails fast: `web`, `admin` (Next.js), `api`, `realtime`, `game-runtime`, `worker`, `media-worker`, `scheduler`, `auth-gateway`. — Next/React serve web and admin, Nest serves the API and Zod validates process settings. All nine dev health checks, config test, lint and types passed.
- [x] 4. Package skeletons: `database` (Prisma, schema folder, models `outbox_events`, `audit_logs`, `feature_flags`), `validation`, `event-contracts` (`EventEnvelope`), `config` (feature flags with production defaults per AGENTS.md), `permissions` (interfaces only), `localization` (ar-EG/en loader + Arabic normalizer with tests), `design-tokens` (spec §2 palette, spacing, radii, type scale), `ui` (shadcn init: Button, Input, Card, Sheet, Dialog, Toast, Skeleton, EmptyState, ErrorState, OfflineBanner), `api-client` (OpenAPI generation script), `analytics` (`track()` + event names), `observability` (logger with redaction). — Prisma and its PostgreSQL adapter provide durable storage, Radix supplies accessible dialogs. Generated Prisma and OpenAPI, six contract/UI tests, lint and types passed.
- [x] 5. `compose.yaml`: postgres, redis-cache, redis-queue, minio + bucket init, mailpit, livekit (dev). `.env.example` from spec §27.3. — Added loopback-only services and generated local credentials. Port test, lint and types passed. Docker runtime verification is deferred to CI.
- [x] 6. Outbox publisher in `worker` + BullMQ setup + one example job with idempotency and retry tests. — BullMQ runs bounded retries with durable event IDs and atomic receipts. Prisma generation, retry unit test, lint and types passed. Live concurrency test awaits Compose CI.
- [x] 7. Web app shell: locale switch with RTL/LTR, dark/light/system theme, fonts, persistent header and five-tab bottom nav (Home, Games, Discover, Dating, Chats) with placeholder pages, desktop sidebar, PWA manifest and a service worker that never caches authenticated responses. — Tailwind, Lucide and bundled Cairo/Inter fonts support the responsive shell. UI tests, lint, types and the Edge journey passed, including RTL, themes and offline state.
- [x] 8. CI workflow: lint, typecheck, unit, integration (compose services), build. — Restricted CI to PRs and main pushes. Trigger and required-command test, lint and types passed. Clean-run evidence follows on the PR.
- [x] 9. Docs: `docs/ARCHITECTURE.md` (one page), `docs/decisions/0001-stack.md`, fill the phase table in `docs/STATUS.md`. — Documented startup, process boundaries, storage, retry semantics and stack choices. Verified all 23 phase rows and startup instructions.

## P00 acceptance

- Local pnpm dev returned HTTP 200 from all nine skeletons. Full Compose startup and queue delivery await CI because Docker is unavailable on this Windows checkout.
- Edge passed Arabic RTL and English LTR navigation, dark/light/system preferences and offline feedback.
- Full local lint, typecheck, 10 unit tests and all nine builds passed. Local integration failed to reach PostgreSQL on 127.0.0.1:5432. Docker is unavailable.
- The former repository rejected Actions startup due to billing. Its PR is untouched. On the new private origin, CI started and exposed a package-manager setup ordering failure. Disabled premature caching, installed the workspace-pinned pnpm and guarded teardown until local configuration exists. PostgreSQL and both Redis instances passed health checks. Escaped the bucket initializer counter and checked its container exit status even if it finished early.

## Backlog

## Known defects

## Spec conflicts

## External approvals and blockers

| Item | Owner | Status |
|---|---|---|
| Former origin Actions billing | Ahmed | Historical only. New private origin runs CI. |
| WhatsApp Cloud API number and use-case approval | Ahmed | open |
| SMS verification provider (fallback) | Ahmed | open |
| Paymob merchant approval | Ahmed | open |
| Egyptian legal review (data protection, telecom, dating) | Ahmed | open |
| Age-assurance vendor | Ahmed | open |
| Production hosting, storage, LiveKit/TURN | Ahmed | open |
| Human review of game content | Ahmed | open |
| Moderation and support staffing | Ahmed | open |

Production flags `dating`, `payments`, `calls`, `voice_rooms` stay OFF until their matching rows are closed.
