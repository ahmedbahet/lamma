# P09 — Games batch D: Secret Impostor, Draw & Guess, Egyptian Challenge, Quick Play
Model: GPT-6.2 Sol · Effort: medium
Prerequisites: P06, P07, P08
Spec: 05 §5.3 games 10, 16, 20; §5.1
Skills: lamma-game-module, lamma-ui-screen

## Steps
1. `secret-impostor`: private role delivery, clue and discussion rounds, voting, both win rules from the spec as config options.
2. `draw-and-guess`: shared canvas with stroke batching and rate limits, secret word only to the drawer, guess matching with the normalizer, report drawing.
3. `egyptian-challenge`: playlist meta-game — host picks games, rounds and difficulty; engine transitions between modules and aggregates scores.
4. Casual Quick Play: `matchmaking_tickets`, `/matchmaking/tickets`, region and game queues in Redis, on timeout, offer to create a room and invite friends.
5. Game Center polish: popular games, recently played, join with code.

## Acceptance
- Required `lamma-game-module` tests pass; impostor role and secret word never appear in other players' views.
- Draw & Guess stays smooth with 10 players on a throttled connection (Playwright with 2 clients minimum).
