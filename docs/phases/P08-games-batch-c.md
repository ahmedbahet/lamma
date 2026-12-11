# P08 — Games batch C: board and skill games
Model: GPT-6.1 Terra · Effort: medium
Prerequisites: P04
Spec: 05 §5.3 games 09, 11, 14, 15, 17
Skills: lamma-game-module, lamma-ui-screen

## Steps
1. `xo`: 3×3, turn validation, win lines, draws.
2. `four-in-a-row`: 6×7 with gravity, wins in all four directions, draws.
3. `memory-match`: server-generated board; unrevealed values never leave the server.
4. `word-challenge`: letter sets, curated Arabic word list behind an interface, normalization policy documented, duplicates rejected, scoring by length and rarity.
5. `quick-reflex`: randomized cue, early responses rejected, server-side timing with a latency allowance.
6. Register all five; casual and friend-challenge modes.

## Acceptance
- Required `lamma-game-module` tests pass for each game.
- Memory Match and Quick Reflex payload tests show no future cue or hidden tile values.
