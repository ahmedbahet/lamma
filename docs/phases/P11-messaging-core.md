# P11 — Messaging core
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P10
Spec: 06 §6.2–6.7, §6.9
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. Tables: `conversations` (with `next_sequence`), `conversation_members`, `conversation_roles`, `messages`, `message_reactions`, `message_receipts`, `conversation_reads`, `message_requests`, `conversation_preferences`.
2. Send flow (§6.5): client message ID as idempotency key, membership and block checks, server sequence per conversation, commit → ack → broadcast; offline recipients notified.
3. Recovery: fetch after last confirmed sequence; no gaps, no duplicates.
4. Direct and group chats (owner, admins, members; capacity 100; history policy on removal).
5. Message requests for non-friends with limits until accepted.
6. Replies, reactions, edit (15-minute window), delete for me / for everyone, pin, mute, archive, typing indicator, privacy-controlled read receipts.
7. Screens: `/chats` (tabs: all, friends, groups, requests), `/chats/[id]`, `/chats/new`, `/groups/create`.

## Acceptance
- Retrying a send never creates a duplicate (concurrency test).
- Removed members receive no later messages.
- An offline recipient recovers every missed message in order.
