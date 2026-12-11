---
name: lamma-phase
description: Run, continue or resume a Lamma build phase from docs/phases. Use this whenever the user says "run phase PXX", "start PXX", "continue", "resume", or anything about the next phase or the build plan, even if they don't name the skill.
---

# Running a Lamma phase

A phase is sized to fit one Codex usage window. Work so that stopping at any moment loses at most one step.

## Start

1. Read `docs/STATUS.md`. If a phase is `IN_PROGRESS`, go to **Resume** instead of starting a new one.
2. Read the phase file `docs/phases/PXX-*.md` and only the spec files it lists under `docs/spec/`. For a section reference like `05 §5.3`, open `docs/spec/05-*.md` and read only that subsection.
3. Check every prerequisite phase is `DONE` or `DONE_WITH_ISSUES` in `STATUS.md`. If not, stop and report what is missing.
4. Copy the phase's steps into `STATUS.md` under **Current phase**, set it `IN_PROGRESS`, commit `PXX.0: plan`.

## Each step

- Implement that step only, following `lamma-backend-module`, `lamma-game-module` or `lamma-ui-screen` as the step requires.
- Add tests for it. Run the narrowest relevant tests, then lint and typecheck for the touched packages.
- Mark the step done in `STATUS.md` with a one-line summary and commit `PXX.n: <summary>`.
- After three failed fix attempts, mark the step `BLOCKED` with a one-line cause, commit, and continue with the next step that doesn't depend on it.

## Staying inside the window

- Steps are ordered core first. Steps tagged `[stretch]` start only after every core step is done.
- Keep context small: don't reopen files you've already summarized, don't print large files, don't paste long logs.
- Never start a second phase in the same session.

## Finish

1. Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm build`, and `pnpm test:e2e` if the phase lists e2e journeys.
2. Fix failures caused by this phase.
3. Check each item under **Acceptance** in the phase file and note the result.
4. Update `STATUS.md`: phase `DONE` or `DONE_WITH_ISSUES`; move unfinished `[stretch]` steps to **Backlog**; list known defects and external blockers.
5. Commit `PXX: complete`. Report: areas changed, tests run with results, open defects, the next phase.

## Resume

1. Read **Current phase** in `STATUS.md` and run `git log --oneline -15`.
2. Run `git status`. If uncommitted changes exist, finish and commit them if they complete the next step; otherwise discard them.
3. Continue from the first unfinished step.
