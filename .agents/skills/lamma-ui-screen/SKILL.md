---
name: lamma-ui-screen
description: Conventions for Lamma frontend work in apps/web and apps/admin — Next.js routes, components, Arabic RTL, required screen states, data fetching, forms and real-time hooks. Use this for any screen, component, layout or styling change.
---

# Lamma UI conventions

## Structure

- Routes in `apps/web/app/(group)/...`. Feature code in `apps/web/features/<module>/` (`components/`, `hooks/`, `api.ts`, `store.ts`).
- Primitives from `packages/ui` (customized shadcn/ui). Colors, spacing, radii and fonts from `packages/design-tokens`; never hardcode them.

## Data

- Server data through TanStack Query and the typed client in `packages/api-client`. Query keys: `[module, entity, params]`.
- Zustand for local UI state only. Forms use React Hook Form with the same Zod schema as the API.
- Real-time through `useSocketEvent` from `features/realtime`. On reconnect, refetch or request missed events by sequence. Optimistic updates roll back on error.

## Every screen has

Loading (skeleton), empty, error with retry, offline (banner or queued state), success feedback, and permission-denied where access can be refused.

## RTL and language

- `dir` and `lang` come from the locale. Logical utilities only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`). Mirror directional icons.
- Strings via `t('module.key')`, adding ar-EG and en entries together.
- User-generated and mixed-direction text uses `dir="auto"` or `<bdi>`.

## Mobile and performance

- Mobile-first, touch targets ≥ 44px, safe-area insets respected.
- Lazy-load heavy features: canvas, LiveKit, media editor, charts. Images through `next/image` with explicit sizes.
- Animations 150–300 ms and disabled under `prefers-reduced-motion`.

## Accessibility

Labels on every input and icon button, visible focus, full keyboard access, AA contrast, live regions for timers, scores and new messages.

## Tests

Component tests for each state. One Playwright journey per user flow on a 390×844 viewport in ar-EG, with slow-network throttling for game and chat flows.
