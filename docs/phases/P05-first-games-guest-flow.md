# P05 — Egyptian Trivia, Who Knows Me Best, guest join and sharing
Model: GPT-6.2 Sol · Effort: medium
Prerequisites: P04
Spec: 05 §5.1, §5.3 (games 01–02), §5.8; 34 §34.1
Skills: lamma-game-module, lamma-ui-screen

## Steps
1. `egyptian-trivia`: 10 questions, 4 options, 15 s, score `100 + floor(50 × remaining/limit)` for correct answers; accuracy-only mode flag; no repeat questions within a room.
2. `who-knows-me`: rotating subject, private subject answer, predictions, reveal, skip without penalty.
3. Question admin API: CSV/JSON import into `question_bank` as `pending_review`; 50 seed trivia questions marked `pending_review`.
4. Screens: `/games`, `/games/[slug]`, `/games/create`, `/game-room/[id]` (lobby + play), `/results/[id]`, `/games/history`.
5. Lean guest route `/join/[token]`: nickname (Arabic, Latin, Franco digits) + warm-up question while waiting; minimal JS bundle.
6. Results: rematch, challenge link that creates a new room with attribution to the sharer, server-rendered share card PNG with correct Arabic shaping, Open Graph tags on `/join/[token]`, Web Share API with download + copy fallback.
7. Analytics: `invite_opened`, `game_joined`, `warmup_answered`, `game_completed`, `challenge_shared`, `game_room_created`.

## Acceptance
- Playwright, throttled mobile profile: guest opens link → warm-up answered in under 30 s.
- Mid-round disconnect → reconnect restores seat, score and remaining time.
- The correct answer is absent from every payload before reveal.
- Share card renders Arabic correctly (visual snapshot test).
