# P04 — Game engine, runtime and rooms
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P03
Spec: 05 §5.4–5.7; 23 §23.1 (game.* events)
Skills: lamma-game-module, lamma-backend-module

## Steps
1. `packages/game-engine`: `GameModule` types (§5.7), state machine (§5.6) with cancel and recovery transitions, seeded RNG, injected clock, action pipeline (action ID dedupe, `stateVersion` check, deadline check).
2. Tables: `game_definitions`, `game_versions`, `game_configs`, `game_rooms`, `game_room_members`, `game_invites`, `game_matches`, `game_rounds`, `game_actions`, `game_snapshots`, `game_results`, `question_bank`, `question_translations`, `question_reviews`.
3. `game-runtime`: one authoritative owner per match (Redis lock with lease and handover), timer scheduling, action log + periodic snapshots, recovery after process restart.
4. Rooms and lobby: create, join, leave, ready, start, kick, host transfer on disconnect, room types from §5.4 (casual private and public now; others as types only). Invite codes: unguessable, revocable, rate-limited.
5. Guests: guest identity row with nullable `user_id` (claimable on registration), allowed only in private casual rooms.
6. Socket protocol for `game.*` events; reconnect with last `stateVersion` returns a personalized snapshot.
7. Results persisted exactly once (idempotency key per match) and exposed via `/matches/{id}/results`.
8. A tiny `test-counter` game module used only by engine tests.

## Acceptance
- Killing `game-runtime` mid-round and restarting resumes the match from snapshot + actions with the same state.
- Duplicate, stale and late actions are rejected (tests).
- Results row count per match is exactly one under concurrent finish events.
