# P00 — Foundation and contracts
Model: GPT-6.2 Sol · Effort: high
Prerequisites: none (docs/PRODUCT_SPEC.md must exist)
Spec: read docs/PRODUCT_SPEC.md only to split it; then 02, 18, 19, 20, 21 §21.6, 27
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. Split `docs/PRODUCT_SPEC.md` into `docs/spec/NN-<slug>.md`, one file per top-level numbered section (01–42), content unchanged. Write `docs/spec/INDEX.md` (one line per file).
2. Monorepo: pnpm workspace, `turbo.json`, strict base `tsconfig`, ESLint + Prettier, `.nvmrc`, root scripts matching the AGENTS.md commands.
3. App skeletons with a `/health` endpoint and Zod-validated env config that fails fast: `web`, `admin` (Next.js), `api`, `realtime`, `game-runtime`, `worker`, `media-worker`, `scheduler`, `auth-gateway`.
4. Package skeletons: `database` (Prisma, schema folder, models `outbox_events`, `audit_logs`, `feature_flags`), `validation`, `event-contracts` (`EventEnvelope`), `config` (feature flags with production defaults per AGENTS.md), `permissions` (interfaces only), `localization` (ar-EG/en loader + Arabic normalizer with tests), `design-tokens` (spec §2 palette, spacing, radii, type scale), `ui` (shadcn init: Button, Input, Card, Sheet, Dialog, Toast, Skeleton, EmptyState, ErrorState, OfflineBanner), `api-client` (OpenAPI generation script), `analytics` (`track()` + event names), `observability` (logger with redaction).
5. `compose.yaml`: postgres, redis-cache, redis-queue, minio + bucket init, mailpit, livekit (dev). `.env.example` from spec §27.3.
6. Outbox publisher in `worker` + BullMQ setup + one example job with idempotency and retry tests.
7. Web app shell: locale switch with RTL/LTR, dark/light/system theme, fonts, persistent header and five-tab bottom nav (Home, Games, Discover, Dating, Chats) with placeholder pages, desktop sidebar, PWA manifest and a service worker that never caches authenticated responses.
8. CI workflow: lint, typecheck, unit, integration (compose services), build.
9. Docs: `docs/ARCHITECTURE.md` (one page), `docs/decisions/0001-stack.md`, fill the phase table in `docs/STATUS.md`.

## Acceptance
- `docker compose up -d && pnpm db:migrate && pnpm dev` starts every app; every `/health` returns 200.
- Web shell renders correctly in ar-EG (RTL) and en (LTR), dark and light.
- Outbox publisher delivers an event exactly once under a retry test.
- CI passes on a clean clone.
