# P07 — Games batch B: social games
Model: GPT-6.2 Sol · Effort: medium
Prerequisites: P05
Spec: 05 §5.3 games 05, 06, 07, 08, 12
Skills: lamma-game-module, lamma-ui-screen

## Steps
1. `bluff-master`: submit bluffs, reject duplicates of the true answer and each other, randomized options, no voting for own bluff, points for correct picks and for fooling others.
2. `truth-or-dare`: truth/dare/skip per player, moderated prompt library with categories, host picks category, no forced participation.
3. `would-you-rather`: vote, then aggregate distribution reveal.
4. `most-likely-to`: group voting, aggregate reveal by default, per-player opt-out from being nominated.
5. `compatibility`: two consenting players, independent answers, similarity summary after both finish, per-question decline, share opt-in.
6. Prompt libraries seeded as `pending_review`; text submissions go through a basic profanity/abuse filter hook (real moderation arrives in P19).

## Acceptance
- Required `lamma-game-module` tests pass for each game.
- Bluff answers and votes stay hidden until reveal; opt-out players never appear as vote targets.
