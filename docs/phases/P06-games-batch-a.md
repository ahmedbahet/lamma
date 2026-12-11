# P06 — Games batch A: question games
Model: GPT-6.1 Terra · Effort: medium
Prerequisites: P05
Spec: 05 §5.3 games 03, 04, 13, 18, 19
Skills: lamma-game-module, lamma-ui-screen

## Steps
1. Shared question-game helpers (multiple choice and free-text with accepted-answer lists and the Arabic normalizer), extracted from trivia without changing its behavior.
2. `egyptian-movies`: categories, rising difficulty, text-only content (no clips or posters).
3. `football-quiz`: questions carry source and review date; current-season questions flagged separately.
4. `guess-emoji`: multiple accepted Arabic and English spellings.
5. `finish-the-phrase`: Egyptian sayings with spelling variants; no song lyrics.
6. `riddles`: optional hints that reduce points; multiple accepted answers.
7. 20 seed items per game as `pending_review`; register all five in the registry and game center.

## Acceptance
- All required tests from `lamma-game-module` pass for each game.
- Normalizer accepts common spelling variants (test table per game).
