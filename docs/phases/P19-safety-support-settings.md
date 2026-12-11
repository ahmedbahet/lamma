# P19 — Trust and safety, support, settings and privacy rights
Model: GPT-6.2 Sol · Effort: medium
Prerequisites: P18
Spec: 16; 15; 26
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. Reports from every surface (profile, photo, story, message, game submission, post, room, account) with §16.1 categories; `reports`, `report_evidence`.
2. Moderation cases: states submitted → triaged → under review → resolved → appealed; `moderation_cases`, `moderation_decisions`, `enforcement_actions`, `appeals`, `moderator_assignments`, `moderation_audit_logs`; priority from §16.6.
3. Enforcement wired into `packages/permissions` (feature restrictions, suspensions, removals) and live disconnection for rooms and calls.
4. `risk_signals` from rate limits, duplicate content, collusion flags; AI-assist moderation behind an interface (Arabic, Egyptian slang, Franco-Arabic), never the sole decision-maker.
5. Settings: every category in §15 at `/settings/*`; blocked-accounts management.
6. Privacy rights: data export job, account deletion workflow (reauth, immediate unavailability, erasure across media, search, caches and jobs), `policy_acceptances`.
7. Support: help articles, tickets with attachments, status tracking, appeals and payment disputes; `support_tickets`, `support_ticket_messages`.

## Acceptance
- Deleted account data is gone from DB, storage, search and caches (integration test).
- Suspended user loses access to restricted features immediately, including open sockets.
