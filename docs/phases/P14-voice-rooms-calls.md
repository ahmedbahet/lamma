# P14 — Social rooms and calls (LiveKit)
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P12
Spec: 11; 06 §6.8
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. LiveKit integration package: server SDK, short-lived scoped tokens, webhook receiver, participant removal.
2. Social rooms: `social_rooms`, members, roles (host, co-host, moderator, speaker, listener), speaking requests, bans, events, schedules; room types from §11.3 (speed dating type exists but stays behind the `dating` flag).
3. Host controls: approve speakers, mute, remove, ban (revokes token and disconnects at the media server), lock, transfer ownership, start a game, end room. No one can enable another person's mic or camera.
4. Room text chat, reactions and game invites over Socket.IO.
5. Calls: 1:1 and group (≤ 8) with ringing (30 s), accept/decline, missed calls, mic/camera/device controls, reconnection; `calls`, `call_participants`; blocks enforced.
6. Screens: `/rooms`, `/rooms/create`, `/rooms/[id]`, `/rooms/scheduled`, `/calls/[id]`, `/calls/history`; home "live now" slot.
7. Everything behind `voice_rooms` and `calls` flags (ON in dev).

## Acceptance
- A banned participant's old token can't rejoin (integration test against LiveKit dev server).
- Two-browser Playwright test: call connects, mute state syncs, hang-up ends both sides.
