# Lamma — Codex runbook

This is for you, not for Codex. Codex reads `AGENTS.md`, the skills in `.agents/skills/`, and the files in `docs/`.

## One-time setup

1. Create the repo and copy this kit in: `AGENTS.md` at the root, `.agents/skills/`, `docs/`.
2. Save the GPT full production spec as `docs/PRODUCT_SPEC.md`. Commit.
3. Install Git, Node.js LTS, pnpm, Docker, FFmpeg (WSL2 on Windows).
4. Add Codex profiles to `~/.codex/config.toml`. Copy the exact model names from `/model`:

```toml
[profiles.heavy]
model = "<GPT-6.2 Sol>"
model_reasoning_effort = "high"

[profiles.standard]
model = "<GPT-6.2 Sol>"
model_reasoning_effort = "medium"

[profiles.light]
model = "<GPT-6.1 Terra>"
model_reasoning_effort = "medium"

[profiles.lane]
model = "<GPT-6 Luna>"
model_reasoning_effort = "low"
```

Start a session with `codex --profile heavy` (or `standard`, `light`, `lane`).

## Every phase

1. Run `/status`. Start a phase only when the five-hour window is fresh. It opens with your first message.
2. Open a new Codex session in the repo with the profile from the table below.
3. Send: `Use the lamma-phase skill to run phase P05.`
4. Let it work. It commits after every step and keeps `docs/STATUS.md` current.
5. Phase done with usage left? Open a new session with `lane` and run one lane task (below).
6. Window ran out mid-phase? In the next window send: `Use the lamma-phase skill to resume the current phase.` Nothing is lost beyond the last unfinished step.
7. If Codex drifts (edits unrelated files, loops on one error), stop it, run `git reset --hard` to the last step commit, and resume.

## Phase table

| Phase | What | Profile | Windows |
|---|---|---|---|
| P00 | Foundation and contracts | heavy | 1–2 |
| P01 | Authentication and accounts | heavy | 1–2 |
| P02 | Permissions, profiles, media | standard | 1 |
| P03 | Real-time, notifications | heavy | 1 |
| P04 | Game engine, runtime, rooms | heavy | 1–2 |
| P05 | First two games, guest join, sharing | standard | 1 |
| P06 | Question games | light | 1 |
| P07 | Social games | standard | 1 |
| P08 | Board and skill games | light | 1 |
| P09 | Impostor, Draw & Guess, Egyptian Challenge, Quick Play | standard | 1 |
| P10 | Friends, discovery, communities, search | light | 1 |
| P11 | Messaging core | heavy | 1 |
| P12 | Chat media, voice notes | standard | 1 |
| P13 | Stories, home feed | standard | 1–2 |
| P14 | Social rooms, calls | heavy | 1–2 |
| P15 | Battles, tournaments | standard | 1 |
| P16 | XP, wallet, store | heavy | 1 |
| P17 | Payments, Lamma Plus | heavy | 1 |
| P18 | Dating, crushes | heavy | 1–2 |
| P19 | Safety, support, settings, privacy | standard | 1–2 |
| P20 | Admin control center | light | 1–2 |
| P21 | Hardening, deployment | heavy | 1–2 |
| P22 | Integration, acceptance | heavy | 2+ |

23 phases, roughly 27–35 windows.

## Three-week schedule

About two windows a day:

- Week 1: P00–P07
- Week 2: P08–P15
- Week 3: P16–P22

If you fall behind, P22's fix pass is where the extra time goes. Don't skip it.

## Lane tasks (cheap model, short, no architecture)

- `Using the lamma-game-module skill, add 40 Egyptian trivia questions in <category> as pending_review with sources. Change no code.`
- `Add the missing English strings for keys that exist only in ar-EG in packages/localization. Change nothing else.`
- `Write Playwright tests for the loading, empty and error states of <screen>. Don't change app code.`
- `Update docs/decisions/ with one record for each decision mentioned in STATUS.md that has no record yet.`

## Things Codex can't do — start them now

- WhatsApp Cloud API number and Meta business verification. Confirm your use case is allowed, since the platform includes dating.
- An SMS verification provider as a fallback.
- Paymob merchant application.
- Egyptian legal review: data protection, telecom rules for calls, and dating.
- An age-assurance vendor for dating.
- Domain, production hosting, object storage, LiveKit/TURN hosting.
- People to review game questions, and moderation and support staff.

Track all of these in the "External approvals and blockers" table in `docs/STATUS.md`.
