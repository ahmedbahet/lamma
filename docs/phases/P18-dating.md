# P18 — Dating, matches and secret crushes
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P13, P14
Spec: 07
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. `AgeAssuranceProvider` interface with a mock (refuses to boot in production) and `age_assurance_records`; dating entry requires opt-in, safety rules acknowledgement, assurance passed.
2. `dating_profiles`, `dating_preferences`; photos chosen from the user's gallery; approximate location only.
3. Discovery: eligibility filters first (assurance, opt-in, mutual preferences, blocks, suspensions), then ranking from §7.5; missing answers lower confidence.
4. Likes and passes in `dating_interactions`; mutual like creates exactly one `dating_matches` row (canonical pair, transaction); unmatch rules.
5. Secret crushes: up to 5, private until mutual, mutual creates a match; never exposed in any API, notification or premium feature.
6. Compatibility questionnaire and results; blind date flow (§7.8) using the Compatibility game from P07; profile reveal only after mutual acceptance.
7. Dating chat via P11 conversation type `dating`; speed-dating room type from P14 enabled for this module.
8. Screens: `/dating` and all routes in §7; everything behind the `dating` flag.

## Acceptance
- Concurrent mutual likes create one match.
- API fuzz test: no endpoint reveals a one-sided crush or like.
- Ineligible accounts (no assurance, blocked, suspended) never appear in discovery.
