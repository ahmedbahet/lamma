# P10 — Friendships, discovery, communities and search
Model: GPT-6.1 Terra · Effort: medium
Prerequisites: P03
Spec: 08; 14 §14.3
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. Friendships: canonical pair table, requests with the §8.3 lifecycle, rate limits and resend cooldown.
2. Blocking wired into friendships, discovery and invites through `packages/permissions`.
3. Discovery: `/discover/users` with interests, language, governorate, games; rule-based suggestions (mutual friends, shared interests, recent players); hard privacy and block filters before scoring.
4. Communities: `communities`, members, roles, posts (text, photo, poll, game invite), comments, reactions, invites, bans; public/private with join requests.
5. Universal search: normalized Arabic/English fields, `pg_trgm` indexes, categorized and permission-filtered results; never private chats, crushes or hidden profiles.
6. Screens: `/discover`, `/people`, `/friends`, `/friends/requests`, `/communities`, `/communities/create`, `/community/[id]`, `/search`.

## Acceptance
- Blocked users can't find, request or invite each other (integration tests).
- Duplicate friendship rows are impossible under concurrent accepts.
