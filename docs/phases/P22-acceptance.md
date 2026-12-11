# P22 — Integration and production acceptance
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P21
Spec: 38 §38.2; 39; 42
Skills: lamma-phase, lamma-backend-module, lamma-ui-screen

## Steps
1. Turn every row of §38.2 into an automated test if not already covered; list coverage in `docs/STATUS.md`.
2. Run the full suites, including e2e across Chromium, WebKit and Firefox on mobile viewports.
3. Fix defects in priority order: security and data loss first, then broken journeys, then UI.
4. Cross-module journey test: invite → guest → register (guest history claimed) → friend → chat → room → battle → reward → story.
5. Update `docs/STATUS.md`: launch checklist (§39) with each item marked done, blocked (with owner) or external.

## Acceptance
- All §38.2 tests pass or are listed with a documented external blocker.
- `docs/STATUS.md` shows a clear list of what blocks public launch.
