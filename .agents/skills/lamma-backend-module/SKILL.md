---
name: lamma-backend-module
description: Conventions for Lamma backend work — NestJS modules, REST endpoints, Prisma models and migrations, socket events, outbox events and BullMQ jobs. Use this whenever backend code, the database schema, an API contract or a background job changes.
---

# Lamma backend conventions

## Module layout

`apps/api/src/<module>/`: `<module>.module.ts`, `.controller.ts`, `.service.ts`, `.policy.ts` (authorization), `.repository.ts` (Prisma access only here), `events.ts` (outbox event types), `__tests__/`.

## Endpoints

- Under `/api/v1`. Request and response schemas live in `packages/validation/<module>.ts` (Zod) and are applied with the shared Zod validation pipe. OpenAPI is generated from them.
- Success: `{ data, requestId }`. Error: `{ error: { code, messageKey }, requestId }`. Codes are `SCREAMING_SNAKE`; `messageKey` maps to localization.
- Cursor pagination: `?cursor=&limit=` (max 50) returning `{ data, nextCursor }`.
- Handler order: authenticate (unless public) → validate → policy check on the specific object → service.
- Write endpoints get a rate-limit decorator. Webhooks live under `/webhooks/{provider}` with signature verification and replay protection.

## Database

- Prisma schema split by domain: `packages/database/prisma/schema/<domain>.prisma`.
- Enforce invariants with database constraints (unique, check, foreign keys, partial unique indexes), not only in code.
- Migrations are expand → backfill → contract, never destructive in one step. Name: `<yyyymmdd>_<module>_<change>`.
- Index only columns that queries use, with a one-line comment saying which query.
- Seeds are deterministic and synthetic.

## Writes and side effects

- Multi-row writes use `prisma.$transaction`. Idempotent operations take an `idempotencyKey` backed by a unique index.
- Side effects (notifications, rewards, feed items, analytics, search indexing) are written as `outbox_events` rows in the same transaction.

## Real-time

- Event names come from `packages/event-contracts`; every message uses `EventEnvelope { eventId, eventType, schemaVersion, occurredAt, correlationId, aggregateId, sequence?, payload }`.
- The server chooses recipients. Clients never join rooms by guessed IDs.
- Durable events are recoverable after reconnect by sequence or state version. Typing and presence may be transient.

## Jobs

One BullMQ queue per domain. Jobs are idempotent, with bounded retries, exponential backoff, a timeout and a dead-letter queue.

## Tests

- Unit: services, policies, pure logic.
- Integration against the docker-compose Postgres and Redis: authorization denials, validation errors, and concurrency for every invariant the change touches (run conflicting requests in parallel).
