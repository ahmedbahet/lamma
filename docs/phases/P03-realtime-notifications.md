# P03 — Real-time backbone and notifications core
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P02
Spec: 23; 19 §19.2; 14 §14.1–14.2
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. `realtime`: Socket.IO with Redis adapter, session-cookie auth on connect, a private room per user, server-side authorization for every room join, disconnect within seconds of session revocation.
2. Delivery: outbox → publisher → real-time fan-out. Durable per-user event stream with sequence numbers and a `sync since <sequence>` endpoint for missed events.
3. Presence: Redis keys with TTL heartbeat; `presence.changed` filtered by privacy settings and blocks.
4. Notifications: `notifications`, `notification_preferences`, `notification_deliveries`, `push_subscriptions`. Categories from §14.1; in-app + socket delivery; web push (VAPID) job; email through a provider interface (mailpit locally); quiet hours, dedupe, expiry; no sensitive previews by default.
5. Web: real-time provider, `useSocketEvent`, reconnect with resync, `/notifications` center, header badge, push opt-in flow.
6. [stretch] k6 smoke script: 2,000 concurrent sockets locally.

## Acceptance
- Dropping a socket mid-stream, then reconnecting, yields no missed and no duplicate events.
- A revoked session's socket disconnects within 5 seconds.
- Disabled categories and quiet hours are respected (tests).
