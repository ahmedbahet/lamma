---
name: lamma-game-module
description: How to build or change a game in Lamma's shared engine (packages/game-engine, packages/game-modules) — rules, scoring, hidden information, question content and game UI. Use this for any game, trivia content, scoring or match-flow work, even small changes.
---

# Lamma game modules

## Contract

Each game is `packages/game-modules/<slug>/` implementing `GameModule<State, Action, View>` from `packages/game-engine`: `id`, `version`, `createInitialState`, `validateAction`, `applyAction`, `onDeadline`, `getPlayerView`, `getResult`.

Module functions are pure: no I/O, no `Date.now()`, no `Math.random()`. Time and randomness come from the engine (injected clock, seeded RNG) so every match is replayable from its snapshot and actions.

## Files

`index.ts`, `state.ts`, `actions.ts` (Zod), `scoring.ts`, `view.ts`, `config.ts` (defaults + Zod schema), `content/` (seed content if any), `ui/` (React components loaded through the web game registry), `__tests__/`.

## Rules

- `getPlayerView` never leaks hidden information: correct answers before reveal, roles, unrevealed cards, other players' answers before reveal, the secret word.
- `validateAction` rejects: wrong phase, not the player's turn, duplicate action ID, stale `stateVersion`, after the deadline, invalid payload.
- Answer options use stable IDs, never array positions.
- Scoring numbers come from `config.ts`, with defaults from `docs/spec/05-*.md`.
- Free-text and word matching uses the Arabic normalizer in `packages/localization` (alef forms, ya/alef maqsura, ta marbuta, diacritics, tatweel, Franco-Arabic digits) plus the question's accepted-answer list.
- Register the game in `packages/game-modules/registry.ts` with metadata: min/max players, typical duration, guests allowed, ranked eligible, categories.

## Content

New questions go into `question_bank` with status `pending_review` unless a human-reviewed source is given. Factual questions (football, movies, history) include a source and review date. No copyrighted lyrics, clips, posters or photos.

## Required tests

- Full match simulation with a seeded RNG at minimum and maximum player counts.
- One test per invalid-action rule.
- Hidden-information test: `getPlayerView` for every player in every phase contains no secret fields.
- Replay test: state rebuilt from snapshot plus actions equals the live state.
- One Playwright journey per game on a 390×844 viewport in ar-EG: create room → play a round → results.
