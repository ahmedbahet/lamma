# P15 — Battles, ratings, leaderboards and tournaments
Model: GPT-6.2 Sol · Effort: medium
Prerequisites: P09
Spec: 12
Skills: lamma-backend-module, lamma-game-module, lamma-ui-screen

## Steps
1. `player_ratings`, `rating_history`, `battle_matches`, `seasons`, `leaderboard_entries`; Elo (K configurable, default 32), provisional ratings, per-game ratings, rank tiers from §12.3.
2. Ranked matchmaking on top of P09 tickets: rating windows that widen over time; fixed competitive configs and approved content versions.
3. Rating applied exactly once per result (idempotency key).
4. Leaderboards in Redis sorted sets, rebuilt from Postgres.
5. Battle modes: 1v1, 2v2, squad, friendly challenge, daily challenge; `teams`, `team_members`.
6. Tournaments: single and double elimination, round robin, groups; registration, seeding, scheduling, forfeits, no-shows, disputes, audited result corrections; `tournaments`, entries, brackets, matches, `competitive_disputes`.
7. Integrity signals: repeated-opponent and collusion flags into `risk_signals` (consumed in P19).
8. Screens: `/battles`, `/battles/ranked`, `/leaderboards`, `/tournaments`, `/tournaments/[id]`, `/teams`, `/seasons`.

## Acceptance
- Replayed result events change ratings once.
- An 8-player single-elimination tournament runs end to end in an integration test, including one forfeit.
