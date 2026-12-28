# Lamma build status

Current phase: P22 — DONE_WITH_ISSUES

### Post-P22 protected domain routing

Local checks passed for canonical origin and upload isolation (2 unit cases), focused ESLint and synthetic production/staging Compose rendering. [Windows preview instructions](../ops/phone.md) require a dedicated protected hostname and disposable data. Hosted integration covers a simulated TLS terminator, Caddy, login, socket and quarantine. Verify the run on the PR before relying on it. External TLS, gateway policy and physical phone behavior remain unverified. No deployment or change to launch gates.

Statuses: TODO · IN_PROGRESS · DONE · DONE_WITH_ISSUES · BLOCKED

## Phases

| Phase | Title | Status | Notes |
|---|---|---|---|
| P00 | Foundation and contracts | DONE | [PR #1](https://github.com/ahmedbahet/lamma/pull/1) · All nine steps and clean CI acceptance passed. |
| P01 | Authentication and accounts | DONE | All ten steps, including WebAuthn, and local acceptance passed. |
| P02 | Permissions, profiles, media | DONE_WITH_ISSUES | All four acceptance checks passed locally. Production scanning and moderation remain pending. |
| P03 | Real-time backbone, notifications | DONE | Six steps, including the 2,000-socket smoke test. All three acceptance checks passed. |
| P04 | Game engine, runtime, rooms | DONE | Eight steps and all three acceptance checks passed. |
| P05 | Trivia, Who Knows Me, guest join, sharing | DONE | Seven steps and all four local acceptance checks passed. |
| P06 | Games A: question games | DONE_WITH_ISSUES | Synthetic fixtures only; reviewed production content remains pending. |
| P07 | Games B: social games | DONE_WITH_ISSUES | [PR #8](https://github.com/ahmedbahet/lamma/pull/8) · Phase acceptance passed. Production prompt review remains pending. |
| P08 | Games C: board and skill games | DONE_WITH_ISSUES | [PR #9](https://github.com/ahmedbahet/lamma/pull/9) · Production word dictionary review remains pending. |
| P09 | Games D: Impostor, Draw & Guess, Egyptian Challenge, Quick Play | DONE_WITH_ISSUES | Phase acceptance passed. Production content review remains pending. [PR #10](https://github.com/ahmedbahet/lamma/pull/10) |
| P10 | Friendships, discovery, communities, search | DONE_WITH_ISSUES | Acceptance passed; production media review remains pending. [PR #11](https://github.com/ahmedbahet/lamma/pull/11) |
| P11 | Messaging core | DONE_WITH_ISSUES | Acceptance passed. Production key and image review remain open. [PR #13](https://github.com/ahmedbahet/lamma/pull/13) |
| P12 | Chat media, voice notes, search and invites | DONE_WITH_ISSUES | Acceptance passed. Production media scanning and moderation remain open. [PR #14](https://github.com/ahmedbahet/lamma/pull/14) |
| P13 | Stories, home feed and recommendations | DONE_WITH_ISSUES | [PR #15](https://github.com/ahmedbahet/lamma/pull/15) · Acceptance passed. Production story media remains in review. |
| P14 | Social rooms and calls | DONE_WITH_ISSUES | Acceptance passed. Production LiveKit/TURN and telecom review remain open. [PR #16](https://github.com/ahmedbahet/lamma/pull/16) |
| P15 | Battles and tournaments | DONE_WITH_ISSUES | [PR #17](https://github.com/ahmedbahet/lamma/pull/17) · Acceptance passed. Production rating calibration and reviewer provisioning remain open. |
| P16 | XP, wallet, store | DONE_WITH_ISSUES | [PR #18](https://github.com/ahmedbahet/lamma/pull/18) · Virtual economy acceptance passed. Tournament reward configuration and dispute finality remain open. |
| P17 | Payments and Lamma Plus | DONE_WITH_ISSUES | [Draft PR #19](https://github.com/ahmedbahet/lamma/pull/19) · Mock acceptance passed. Live Paymob processing and receipt delivery remain open. |
| P18 | Dating and crushes | DONE_WITH_ISSUES | [PR #20](https://github.com/ahmedbahet/lamma/pull/20) · Synthetic acceptance passed. Production dating is disabled pending age-assurance, legal and moderation approvals. |
| P19 | Safety, support, settings, privacy | DONE_WITH_ISSUES | Both acceptance checks passed locally. Production erasure and operational approvals remain open. |
| P20 | Admin control center | DONE_WITH_ISSUES | Both acceptance checks passed. Staff provisioning, live availability and invitation attribution remain open. |
| P21 | Hardening and deployment | DONE_WITH_ISSUES | [PR #23](https://github.com/ahmedbahet/lamma/pull/23) · Written acceptance met. Load targets failed and release remains on hold. |
| P22 | Integration and acceptance | DONE_WITH_ISSUES | [PR #24](https://github.com/ahmedbahet/lamma/pull/24) · Written phase criteria met. Public launch blocked. |

## Current phase

P22 — DONE_WITH_ISSUES. [PR #24](https://github.com/ahmedbahet/lamma/pull/24) follows P21 at `525ffcb`. This is the final planned phase. **Public launch remains blocked.**

- [x] P22.1 Matched all 30 §38.2 rows to tests. The acceptance matrix records 29 passes and one documented external blocker. Operations must demonstrate representative site recovery, including media, erasure reconciliation and settlement integrity.
- [x] P22.2 Ran the full Foundation suites with mobile viewports across Chromium, WebKit and Firefox. The projects cover different capabilities. Physical devices and remaining engine-specific journeys are outside this evidence.
- [x] P22.3 Resolved the observed test failures on the integrated run below. Retained authentication, privacy, recovery, timing and browser assertions. Outstanding issues are recorded below.
- [x] P22.4 Integration test passed for invite → guest → registration with history claim → friend → chat → room → battle → reward → story.
- [x] P22.5 Classified all 25 §39 items with responsible functions and §42 dependencies. Public launch remains blocked.

### P22 acceptance result

Both written phase criteria are satisfied. The critical matrix below covers every §38.2 row with a pass or named external blocker. All 25 §39 launch items have an owner and evidence or required action. Five are done, ten are blocked and ten are external. There are no P22 stretch items.

[Foundation on f41a4214f38db84c3a7aede55b02a2f97191d0dd](https://github.com/ahmedbahet/lamma/actions/runs/52174422095) passed lint, typecheck, 334 unit tests, 117 integration tests with two gated skips, nine health checks, five focused Chromium checks, all 111 browser cases (37 + 38 + 36), and nine builds. The full matrix passed 59 Chromium, 26 WebKit and 26 Firefox cases. This included the real peer Stories click, authenticated read and expiry denial. Precompiling the anonymous shell removed cold compilation from that click. The earlier timeout alone does not establish a product defect. The two CI-skipped privacy files passed separately on isolated databases at `4972b33` and are not included in the 117.

History scanning reported no leaks. The dependency gate passed with two moderate findings. Synthetic PostgreSQL recovery measured RPO 1.028625 s and RTO 0.29 s. Representative recovery, P21 capacity targets, device verification, operational readiness and provider, security and legal approvals remain open. The successful run still logged a Wallet balances hydration mismatch and a dev Fast Refresh reload. Frontend QA should verify the Wallet initial render on a release candidate. The history below retains earlier failures and partial results. No deployment or production feature activation occurred.

[The documentation-only follow-up](https://github.com/ahmedbahet/lamma/actions/runs/52178147056) passed 109/111, including Stories on all three engines. Two Chromium social games missed the saved-answer acknowledgement. The engine rejects stale versions and the gateway delivers per socket. The logs did not identify an individual stale command, but the journeys allowed the next browser to submit before it had applied the preceding action. Bluff Master and Most Likely To now verify both acknowledgement and next-player state version within the same five seconds. The match card exposes only the existing numeric version alongside the round. No game rules, deadlines or retries changed. Engine and both module suites passed 23/23 locally, with focused lint and typecheck. The [PR checks](https://github.com/ahmedbahet/lamma/pull/24/checks) remain the merge gate on the exact revision.

### P22.5 public launch checklist (§39 and §42)

**Public launch is blocked.** Done applies only to the tested scope described here. Blocked names the responsible function for unfinished verification. External requires a decision, authorization or operational evidence beyond this checkout. Owner roles identify who needs to act and do not imply approval or staffing. The §42 development review for launch still requires device coverage and assessment of remaining issues.

| Launch item | Status | Owner | Evidence or required action |
| --- | --- | --- | --- |
| All 15 major modules implemented | Blocked | Product and Engineering | Reconcile all 15 modules against the integrated release. Earlier phase records include unresolved functionality and operational gaps. |
| All 20 games playable and tested | Blocked | Games QA | P05–P09 and automated gameplay checks cover the catalog in parts. Verify playability of all 20 on the release candidate with approved content. |
| Arabic/English localization complete | Blocked | Localization QA | Five bilingual title journeys passed across three engines. Audit remaining screens, forms, errors and mixed-direction input. |
| Responsive mobile and desktop UX | Blocked | Frontend QA | Complete §38.3 desktop, phone, input and device checks below. |
| Accessibility acceptance completed | Blocked | Accessibility QA | Complete keyboard, screen-reader, contrast and layout checks beyond the automated sample. |
| Approved phone-verification provider operational | External | Identity and Legal | Obtain WhatsApp use-case approval or authorize an alternative. Verify actual delivery before activation. |
| Secure sessions and account recovery | Done | Identity | P01 and the Arabic auth browser journey cover recovery. P22 verified rotation and revocation with synthetic sessions. Provider approval remains separate. |
| Profile and ten-photo enforcement | Done | Profiles | Cross-user edits were denied and concurrent gallery additions capped at ten plus a separate primary image. |
| Chat and reconnect recovery | Done | Messaging | Offline Chromium recovery, ordered history, access removal and scoped reconnect checks passed. Capacity remains blocked separately. |
| Story 24-hour expiration and six-month purge | Done | Media | Public and custom expiry and six-calendar-month object removal passed on disposable storage. |
| Adult eligibility and age assurance operational | External | Trust and Safety and Legal | Select and approve a privacy-preserving age check and verify operations before enabling dating. Mock assurance only. |
| Mutual-consent matching and private crushes tested | Done | Dating QA | Synthetic tests verified one-sided privacy, consent checks and one match under concurrent likes. |
| Blocking and reporting enforced globally | Blocked | Trust and Safety QA | Block and report tests cover several modules. Verify the complete contact, reporting and enforcement matrix including cross-module paths. |
| Trained moderation and support staff available | External | Support and Trust and Safety | Confirm trained coverage, escalation responsibility and operating hours. |
| Appeal and emergency workflows tested | Blocked | Trust and Safety | Appeal ownership, deduplication and audit passed. Exercise the complete emergency response and escalation workflow with authorized staff. |
| Production infrastructure deployed | External | Operations | No deployment performed. Validate private infrastructure, restricted environments, recovery and rollback before launch. |
| Load testing passed | Blocked | Performance Engineering | Planning reached 434/3,000 sockets. Warmed chat p95 reached 596.61 ms against 500 ms with one dropped iteration. Retest unchanged targets on representative isolated capacity. |
| Database backups and restoration tested | Blocked | Operations | Local database timing and isolated deletion replay passed. Demonstrate the approved objectives across a representative full-site recovery. |
| Monitoring and alerting operational | Blocked | Operations | Local telemetry, target and dashboard checks passed. Verify live alert routing, on-call response and retention. |
| Security review and penetration test completed | External | Security | Arrange independent authorized review and testing before unrestricted operation. Dependency and secret scans cover only part of this requirement. |
| Egyptian privacy and legal review completed | External | Legal | Confirm licensing, processing, retention and cross-border transfer obligations for Egypt. |
| Telecom/provider requirements resolved | External | Legal and Communications | Resolve telecom requirements and validate voice and video on intended networks. |
| Payment-provider approval completed | External | Finance and Legal | Obtain merchant approval and commercial review. Only mock settlement and refund paths were exercised. |
| Terms, privacy and retention policies published | External | Legal and Product | Approve and publish all required notices and policies. No publication was performed. |
| Licensed game and media content approved | External | Content and Legal | Review question banks, artwork, dictionaries and media rights and retain approval records. |

### P22.4 cross-module journey

On `6227872` plus `tests/integration/acceptance-journey.test.ts`, Node 24 single-worker Vitest passed 1/1 in 55.44 s (12.48 s test body). Focused ESLint and incremental workspace typecheck passed. The fixture ran the Nest HTTP API, two authoritative XO matches with session-checked moves, worker projections and disposable PostgreSQL and Redis. The game clock advanced at phase deadlines. The host was a synthetic account, phone verification was mocked and the worker used a no-op notification transport.

The invited guest submitted a warm-up answer, played a private match, registered and rotated sessions. The original seat and answer belonged to the new user and their history contained the actual match score. That account added the host as a friend, sent a direct message read by the host, opened a duel that the host accessed, won and received a reward tied to its result. The wallet matched the reward. A friends-only story was readable by the host and returned 404 to an outsider. This is an integration journey. It does not verify browser gestures, socket transport, or provider delivery. Local fixtures were removed.

### P22.2 mobile browser coverage

Added separate WebKit and Firefox projects for the five `tests/e2e/page-titles.spec.ts` journeys. Both use 390×844 touch viewports. WebKit also uses mobile emulation. Firefox does not support Playwright's isMobile setting. Foundation installs the pinned Playwright Firefox browser in CI. The existing Chromium and WebKit voice projects remain. Local enumeration verified 67 cases exactly once across two sequential shards (34 + 33), including five per new project. CI unit tests passed 4/4, ESLint and incremental workspace typecheck passed. [Foundation on c89639fd664fdb3b99d6d1b653c25cd9537d15b7](https://github.com/ahmedbahet/lamma/actions/runs/52109737932) passed both shards, 34 and 33 with no browser skips. Exact-revision Playwright enumeration reconciles these 67 passes to 56 Chromium, six WebKit (five title journeys and one voice journey) and five Firefox. The separate focused run passed five cases. Lint, types, 334 unit tests, 116 integration tests (two database-gated skips), health and nine builds passed. These desktop browser runs with mobile viewports do not certify physical devices. The remaining browser matrix, including Chromium-specific network controls and synthetic media launch paths, is still open.

#### Expanded mobile projects

[Foundation on cbdf68e](https://github.com/ahmedbahet/lamma/actions/runs/52128747753) failed before this expansion. Chromium could not find the active membership heading within 5 s in `payments.spec.ts:68` after navigating to billing. Shard 2 passed 33 and failed one. Build skipped. Keep the billing assertion unchanged. After the first shard runs, collect remaining shard results even on failure. All failures still block the build.

On `cbdf68e` plus the project changes, local Playwright discovery compared all 70 original cases by project, file and title. All remain exactly once. Three sequential one-worker shards (37 + 38 + 36) partition 111 cases without duplicates. The five-case Chromium smoke selection is unchanged. Four workflow unit tests, focused ESLint and incremental workspace typecheck passed. WebKit and Firefox are absent locally. The run below provides execution evidence.

[Foundation on 2baba75](https://github.com/ahmedbahet/lamma/actions/runs/52131916621) failed. The five focused Chromium cases passed separately. Full shards passed 37/37, 36/38 and 28/36. Matching all ten failed project/file pairs against the enumerated matrix gives 101/111 passed with no browser skips. Build skipped. This evidence covers desktop engines at mobile viewports only.

| Engine | Passed | Failures for browser QA and Engineering |
| --- | --- | --- |
| Chromium | 59/59 | None. The previous billing timeout did not recur. |
| WebKit | 20/26 | Navigation interrupted by another navigation at `competition:46`, `p19-session1:39`, `profile:45`, `social:78` and `stories:124`. Email confirmation at `payments:40` hit the 180 s test limit. |
| Firefox | 22/26 | `NS_BINDING_ABORTED` at `competition:46`, `payments:73` and `social:101`. Synthetic voice in `messaging:157` remained in the permission state after 15 s instead of recording. |

Locations refer to `tests/e2e/<name>.spec.ts` on that commit. Investigate the competing navigations and permission transition before assigning causes. No assertion or timing limit changed. P22.2 and P22.3 remain open.

- Chromium retains 59 cases. WebKit and Firefox now each select the same 26 cases. Both use touch at 390×844 for the primary page. Firefox lacks Playwright mobile emulation. WebKit retains its dedicated voice project. The Firefox voice fixture keeps synthetic capture, tap, upload, delivery, playback and 1.5× speed checks.
- Each set includes five bilingual title journeys, five Arabic axe checks, two Notifications cases, three settings/support/privacy/appeal cases, message requests and voice notes, plus one each for auth recovery states, competition, economy, Game Center invitations, mock billing, profile editing, shell preferences, social discovery and Stories.
- Browser QA still owns equivalents for CDP WebAuthn, CPU and bandwidth controls, clipboard permissions, fake call devices and the offline service-worker provenance assertion. Keep Chromium checks until equivalent evidence exists. Platform QA owns install and push compatibility, physical devices, real permission prompts, suspension and background delivery. No real provider or device was exercised here.
- Reconciled all 30 §38.2 requirements with the evidence matrix. It records 29 passes and the documented Operations blocker for representative full-site recovery. The §39 launch checklist remains blocked independently.

#### P22.3 navigation and delivery investigation

[Foundation on d160e2e](https://github.com/ahmedbahet/lamma/actions/runs/52136754553) passed 99/111 browser tests. Chromium passed 59/59. WebKit passed 19/26 with competing navigations in auth, competition, settings, profile, social and Stories plus a timeout before email confirmation. Firefox passed 21/26 with aborted navigations in economy, payments and social, voice stuck at permission and three durable events instead of four in Notifications.

- Logs showed Fast Refresh full reloads and WebKit returning to the outgoing route during a new navigation. To test this explanation, `stable-navigation.ts` isolates only Next dev's loopback `/_next/hmr` socket on the primary WebKit and Firefox pages in those eight multi-navigation files. The development build preserves mock settings and live Socket.IO routing. No navigation retry or error suppression.
- The inbox can refresh at socket connect before the worker publishes delivery. The worker skips delivery after read or clear. Require the first two durable events before marking read, retaining the four-event check after the second login.
- Check native form validity, registration response and onboarding navigation before email confirmation. On voice failure report only user activation and synthetic audio resume booleans. Keep the original tap, media and timing assertions.
- Local Edge loopback probe passed for HMR isolation, a live Socket.IO path handshake and a nonmatching path. Focused lint, workspace typecheck and discovery of all 111 cases passed. Hosted execution is required for browser outcomes.

[Foundation on 21fe002](https://github.com/ahmedbahet/lamma/actions/runs/52156817222) passed 94/111. Chromium passed 59/59, WebKit 18/26 and Firefox 17/26. Both Notifications cases passed on all engines. Isolating HMR prevented normal interaction in all eight selected files in both non-Chromium engines. The billing journey failed before registration, so this run could not diagnose email confirmation. Firefox reported an active gesture and a synthetic AudioContext that had not resumed when recording timed out.

Removed all socket interception. For direct visits between documents, unload the old page before compiling the next route in WebKit and Firefox. Keep native sockets, the same browsing context, actual link clicks and reloads. Four local navigation-order probes checked option forwarding and rejection propagation. CI unit tests passed 4/4, focused lint and typecheck passed, and all 111 cases remain. The third hosted shard uses a private Unix socket and a synthetic null sink. PulseAudio and its utilities are installed only on the ephemeral runner if missing so headless Web Audio has an output clock without hardware. No microphone grants or autoplay policy changes.

[Foundation on ceb8b8f](https://github.com/ahmedbahet/lamma/actions/runs/52163300017) passed 110/111 (37/37, 38/38, 35/36) and five focused Chromium cases. Chromium passed 59/59, Firefox 26/26 including voice, WebKit 25/26. No direct-visit interruption recurred. Build skipped. The synthetic voice pass is evidence for the null sink fixture only.

The sole failure was WebKit billing. Form validity and the registration HTTP 2xx checks passed. During the wait for the app redirect to `/onboarding`, the trace reported two navigations to `/register` before the 180 s test timeout. The shard logged a Fast Refresh reload. No email confirmation action had run. Use the isolated WebKit request fixture to compile `/onboarding` before the registration document exists. Require HTTP 200 without redirection. Keep the same browser, app-driven redirect, email confirmation, payment and refund assertions and overall time limit. Focused lint and types passed. All three billing cases were discovered.

### P22.1 recovery drill (§38.2)

The owner approved a full-site RPO of at most 15 minutes and RTO of at most four hours. Operations still needs to demonstrate both on a representative isolated recovery. The database runbook retains its tighter five-minute and sixty-minute targets.

On 2026-12-27, `node ops/backup/test-restore.mjs` on `5b08a87` plus the timing changes passed in a networkless PostgreSQL 17 container. Logical restore and base backup verification passed. After WAL archival, the drill simulated an immediate primary failure and copied the base backup to a fresh directory. Replay to `lamma_checkpoint` preserved rows 1 and 2 and excluded the later committed row 4. The restored commit timestamp matched the original.

- Database RPO was **1.121173 s** from the last recovered commit at 14:26:11.833007 UTC to outage at 14:26:12.954180 UTC.
- Database RTO was **0.61 s** by monotonic clock through shutdown, copy, replay, promotion and successful data and write checks. Five isolated timing probes accepted equality at both owner limits and rejected either overrun, negative loss and zero elapsed time.

This tiny tmpfs fixture forced a WAL switch and waited for archival. It excludes provisioning, remote backup transfer, normal archive lag, media recovery and reopening service. Separate privacy and finance passes below do not establish integrated recovery. Before reopening, verify the independent deletion register, erased objects, session invalidation and ledger reconciliation with no resurrected data or duplicate settlements.

### P22.2 device and accessibility audit (§38.3)

On `db73bec` plus `tests/e2e/offline-accessibility.spec.ts`, one headless Edge worker on Windows passed 3/3 cases in 15.1 s. Each used a fresh ephemeral loopback origin, the real offline route and service worker, synthetic online HTML and a synthetic private navigation. Widths 320, 390 and 1280 at height 844 passed with reduced motion. Checks covered Arabic RTL and English LTR, the accessible retry name, 44 px minimum target dimensions, no horizontal overflow, Tab focus, Enter recovery after reconnect and only `/offline` in Cache Storage. Axe found no violations under the selected WCAG A/AA tags. The service worker VM test, focused ESLint and workspace typecheck passed. This isolates fallback behavior from Next.js routing.

| Area | Evidence and remaining work |
| --- | --- |
| Windows Edge | Local synthetic checks above and prior P21 mobile emulation. Physical touch, assistive technology and desktop journeys across the product remain open. |
| Chrome and Firefox | Linux Playwright Chromium and Firefox evidence above. Verify branded Chrome and the remaining Firefox journeys, including Firefox equivalents for Chromium-only network controls. |
| Safari and Samsung Internet | WebKit covered six cases. Safari on macOS and iPhone, Chrome and Samsung Internet on Android, and device-specific behavior are unverified. |
| Background execution and connectivity | Automated offline recovery, reconnect and throttled scenarios cover only part of the risk. Check suspension, resume, interrupted uploads and calls on low-memory phones and slow or intermittent mobile networks. |
| Push and installation | Synthetic consent, rejected subscription rollback, install prompt and fallback checks exist. Verify installed and browser modes, platform restrictions, denial, revocation and real background delivery on supported devices. |
| Media and screen sharing | Synthetic microphone and camera checks passed. Verify device permissions, background restrictions and network transitions. Screen sharing support, restriction messaging and fallback remain unverified. |
| Arabic input and accessibility | Localized titles, RTL/LTR, keyboard and targeted axe checks do not cover Arabic keyboard composition, virtual keyboard occlusion, screen readers or full WCAG 2.2 AA acceptance. |

**Earlier CI failure.** [Foundation attempt 2 on 5b08a87](https://github.com/ahmedbahet/lamma/actions/runs/52120437101/attempts/2) ran after the earlier Actions billing block. Audit, lint, typecheck, unit, prior restore script, integration, health, focused Playwright and shard 1 passed. Shard 2 had 33 passes and one failure. At `tests/e2e/stories.spec.ts:90` the viewer could not find the published story text within 30 seconds. Build skipped. Subsequent results are recorded in the acceptance summary.

### P22.3 Stories investigation and remaining gates

[Foundation on 9c53e77](https://github.com/ahmedbahet/lamma/actions/runs/52167583584) passed 110/111. Firefox and WebKit each passed 26/26 including registration and billing. Chromium passed 58/59. Stories found the published Home link and clicked, but never reached the viewer URL or observed a story GET. No page error was reported. The separate hydration warning named Wallet balances. No evidence attributes the Stories timeout to that warning. Build skipped.

The browser fixture now requests the dynamic viewer shell in an isolated, cookie-free request before opening peer Home. It checks HTTP 200 and absence of the published text. This separates cold dev compilation from the click. The real peer still has to follow the Home link, render the text within 30 seconds and receive the authenticated story GET. Failure diagnostics count return navigations to Home and record route status codes only. A cached-build mobile Edge run passed 1/1 in 41.3 s, including poll, reply, insights, expiry 404, archive and deletion. Synthetic fixtures were removed. Focused lint and incremental typecheck passed. The local build cannot reproduce dev reloads.

On `4972b33` plus the `tests/e2e/stories.spec.ts` diagnostics, focused ESLint, incremental workspace typecheck and one mobile Edge worker passed (1/1 in 48.8 s). Six prebuilt web routes and 23 scripts were available on loopback. This used cached P21 app builds with unchanged Home and Stories code, disposable services and synthetic accounts. The creator and peer have independent cookies, a new friendship and a fresh story. The Home link matched the published path, the viewer reached that path, the peer GET returned 200 and the original 30-second visibility check passed. Poll, private reply, insights, 404 after expiry, archive and delete passed.

[Foundation on 4972b33](https://github.com/ahmedbahet/lamma/actions/runs/52125189079) passed before these diagnostics, including five focused cases, 36 + 34 browser cases and nine builds. Audit reported two moderate findings. The synthetic database drill measured 1.036879 s RPO and 0.32 s RTO. The original Stories test passed unchanged.

The prior CI click completed but no trace or response status survived. A timeout alone cannot distinguish navigation, API denial, missing text or rendering. On recurrence the test reports route match, GET status codes and a page-error flag without logging session or story content. No product change, retry or relaxed assertion.

**Recovery safeguards on `4972b33`.** Single-worker Vitest ran each gated integration file separately with fresh PostgreSQL, Redis and MinIO fixtures. `tests/integration/privacy-restore.test.ts` passed 1/1 in 36.63 s. Reopening failed closed on wrong lineage. Replay covered pending and completed deletions, old credentials, media, search and cache. `tests/integration/privacy-finance.test.ts` passed 1/1 in 17.17 s. Erasure preserved ledger totals, then mock refund reconciliation and replay left exactly +100, −25 and −75 credits with zero balance and 4900 minor units refunded. Both stacks were removed. These tests do not time an integrated site restore.

**Remaining work by scope**
- Repository and QA work includes current-head CI, resolving reproducible failures, broader WebKit and Firefox journeys, module and game coverage, localization, accessibility, global block/report enforcement and emergency workflow checks.
- Device and operational evidence includes real browsers and phones, physical accessibility and media checks, unchanged capacity gates, monitoring response and representative site recovery with independent backups.
- External launch gates and owners are listed in §39 above, including infrastructure, provider, staffing, security, legal, policy and content approvals. The §38.2 backup row retains its Operations blocker.

### P22.1 critical acceptance audit

[Main CI at 525ffcb](https://github.com/ahmedbahet/lamma/actions/runs/52094207868) passed 334 unit tests, 114 integration tests with two database-gated skips, 56 browser cases and nine builds. The browser configuration covered Chromium and a WebKit voice journey. Full mobile WebKit and Firefox remain open.

On `d0573b6` plus the profile regression in this checkpoint, Node 24 and single-worker Vitest passed 4/4 tests across `challenge`, `auth-api` and `profiles` using disposable PostgreSQL 17, Redis, mock providers and loopback HTTP. Verified challenge expiry, replay and sender binding, denied access after session revocation, and authenticated self-edit versus rejected cross-account writes. The owner row remained unchanged. Focused ESLint and workspace typecheck passed.

**Rights and safety checkpoint on `46e92dbad01afa78ba0f97557fcb06b1231e5e70` plus the discovery assertions.** Node 24 Vitest with one worker passed 7/7 in 79.82 s on disposable loopback PostgreSQL and Redis with mock providers. Focused ESLint and incremental workspace typecheck passed. No application or feature configuration changed.

- `tests/integration/messaging.test.ts` verified concurrent retries, encrypted persistence, outbox counts and recovery of sequences 1–6. `tests/integration/chat-groups.test.ts` denied removed readers and protected messages sent during absence after readmission. `tests/integration/friendships.test.ts` checked one relationship after five accept retries and denied blocked requests in both directions. A temporary extra count assertion duplicated the existing pair check and was removed.
- `tests/integration/dating-discovery.test.ts` now also requires 403 with no data for missing assurance, missing consent and suspension, alongside an eligible viewer control. `tests/integration/dating-crushes.test.ts` compared recipient surfaces before and after a one-sided selection. `tests/integration/dating-matches.test.ts` checked one persisted match under concurrent likes. `tests/integration/admin.test.ts` exercised role scopes, approvals, access to assigned records and staff revocation.
- Additional unchanged evidence from [main CI on 525ffcb](https://github.com/ahmedbahet/lamma/actions/runs/52094207868), inspected without rerunning those suites here. `tests/e2e/messaging.spec.ts` took the recipient offline and recovered two missed messages in order after cursor 1 in Chromium. `tests/integration/calls.test.ts` denied a blocked call and token, and `tests/integration/dating-communication.test.ts` denied room reentry after blocking. `tests/integration/moderation-review.test.ts` linked the audited decision to enforcement, denied a third-party appeal and persisted one appeal on retry with the case marked APPEALED. Global launch readiness remains a separate §39 review.

**Media, gameplay and financial integrity audit at `73689696e7e4e449857d966d0d6f787eff249d04` plus the story test changes.** Node 24, single-worker Vitest and disposable PostgreSQL, Redis and MinIO passed 3/3 integration cases in 39.14 seconds. `tests/integration/story-access.test.ts` now covers EVERYONE without an explicit recipient as well as CUSTOM. Detail, link issuance and signed reads were denied after expiry while the owner retained archive access. `tests/integration/story-retention.test.ts` kept quarantine and all renditions one millisecond before the February 28 deadline for an August 31 publication and verified removal at the deadline. `apps/api/src/stories/story-retention.test.ts` passed 1/1 for the 24-hour and six-calendar-month calculations. Focused ESLint and incremental workspace typecheck passed. The temporary services were removed.

**Reused evidence.** The following assertions ran in [green main CI at 525ffcb](https://github.com/ahmedbahet/lamma/actions/runs/52094207868). The application and the listed tests are unchanged. These were reviewed here without repeating those suites.

- Gallery and delivery cover ten accepted concurrent attachments, one conflict, separate primary photo, and revoked private, replaced and deleted image reads.
- The game module tests below verify trivia views without answer keys, player-specific roles and secret words, and rejection of duplicate and late actions. Runtime and socket tests recover saved state plus the action tail and deliver only authorized personalized snapshots. Matchmaking publishes two copies of the finish event and checks one rated game per player, two history rows and exact ratings.
- Social room media verifies disconnection, denied rejoin, 401 on old-token validation and failed signaling against local LiveKit. Calls deny tokens before acceptance. The Chromium fixture verifies microphone off → on → off. Camera coverage follows below.
- Store purchases race to one success and one conflict with the expected balance. Replayed finish events produce the expected reward counts and reconciled wallet totals. Mock checkout return parameters leave the order pending without a wallet. Duplicate signed callbacks produce one receipt and one ledger credit.
- Privacy erasure checks derived database records, storage, cache, search and retention of an unrelated profile. The separate [P21 checkpoint](https://github.com/ahmedbahet/lamma/commit/8953190bfd66ed2b2f35f7c7b292e776b65aafa4) also passed `privacy-finance` and `privacy-restore` on independent disposable databases as recorded below. CI skips these two gated files. No new finance or privacy fixtures were used here.

**Camera consent preparation on `f1a7bb4`.** Added a two-party mobile video journey in `tests/e2e/live-media.spec.ts`. A separate 390×844 Edge probe on ephemeral loopback confirmed that Chromium's automatic fake permission UI grants unwanted access to fake devices. The video case uses fake devices without that switch. With the test observer, microphone-only permission produced NotAllowedError and zero live video tracks, an explicit camera grant and capture produced one, and stopping it returned to zero. No physical media or frames were recorded. Playwright listed all three media cases, focused ESLint and workspace typecheck passed. The real application journey awaits private CI.

- [First video run on 2aab86b](https://github.com/ahmedbahet/lamma/actions/runs/52102722631) passed four focused cases and failed the camera-on assertion after a denied attempt. Full shards and build did not run. Added an origin-specific grant, explicit browser permission check and separate denial and live-track assertions. Camera acceptance remains open.

- [Second video run on 6443b51](https://github.com/ahmedbahet/lamma/actions/runs/52103963605) passed four focused cases but recorded zero NotAllowedError events on the denied tap. A separate Edge probe using the installed LiveKit client's track creation API with a fake device observed denied permission, one NotAllowedError, one live track after granting permission, then zero after stop. The next browser case selects full headless Chromium and checks the permission and presence of a synthetic input before capture. Only counts and allowlisted error categories are inspected.

**Camera and microphone consent passed** in [Foundation on 10d59d1fc522013706b0abf87c12e8ae785af30b](https://github.com/ahmedbahet/lamma/actions/runs/52105392046), superseding the two earlier failures. Two 390×844 Chromium sessions exercised the actual call UI and private LiveKit fixture using synthetic devices. Both cameras began inactive. The first camera tap with microphone-only permission gave NotAllowedError and no remote video. After permission and an explicit tap the caller had one live track and the peer saw video without capturing locally. Camera off removed the remote video and stopped capture. After re-enabling, a remote hangup stopped capture again. Microphone state synchronized off → on → off. No physical device, recording or external network quality was tested.

Foundation passed lint, types, 334 unit tests, 116 integration tests with two gated skips, nine health checks, five focused browser cases, 57 full browser cases (31 + 26) and nine builds. At that checkpoint 29 §38.2 rows were verified. See the recovery drill above for the remaining row.

Names below refer to `tests/integration/<name>.test.ts` unless a path is given. Review means the candidate still needs assertion-level verification or additional tests. A green suite alone does not establish coverage.

| Module | §38.2 requirement | Evidence or candidate | Status |
| --- | --- | --- | --- |
| Authentication | Expired and replayed codes rejected | `challenge` | Passed |
| Authentication | Wrong sender cannot authenticate a challenge | `challenge` | Passed |
| Sessions | Revoked sessions lose access | `auth-api` | Passed |
| Profiles | Users cannot edit another person's profile | `profiles` | Passed |
| Gallery | Simultaneous uploads cannot exceed 10 photos | `gallery` | Passed |
| Gallery | Deleted/private images cannot be fetched improperly | `gallery`, `delivery` | Passed |
| Stories | Public audience access ends at 24 hours | `story-access` | Passed |
| Stories | Six-month purge removes associated stored media | `story-retention` | Passed |
| Chats | Retry does not duplicate messages | `messaging` | Passed |
| Chats | Removed members cannot access future messages | `chat-groups` | Passed |
| Chats | Offline recipients recover missed messages | `messaging`, `tests/e2e/messaging.spec.ts` | Passed |
| Friendships | Duplicate relationships cannot be created | `friendships` | Passed |
| Blocking | Blocked users cannot initiate prohibited contact | `friendships`, `chat-groups`, `calls`, `dating-communication` | Passed |
| Dating | Ineligible users cannot enter dating discovery | `dating-discovery` | Passed |
| Crushes | Unreciprocated selections remain private | `dating-crushes` | Passed |
| Matching | Concurrent likes create exactly one match | `dating-matches` | Passed |
| Games | Hidden answers and roles are not exposed | `packages/game-modules/egyptian-trivia/__tests__/trivia.test.ts`, `packages/game-modules/secret-impostor/__tests__/impostor.test.ts`, `game-sockets` | Passed |
| Games | Duplicate or expired actions are rejected | `packages/game-modules/xo/__tests__/xo.test.ts`, `game-sockets` | Passed |
| Games | Disconnect recovery preserves authoritative state | `game-runtime`, `game-restart`, `game-sockets` | Passed |
| Battles | A result modifies skill rating only once | `matchmaking` | Passed |
| Rooms | Banned participants cannot reuse access tokens | `social-room-media` | Passed |
| Calls | Camera and microphone remain consent-controlled | `calls`, `tests/e2e/live-media.spec.ts` | Passed |
| Wallet | Concurrent purchases cannot overspend balance | `wallet-ledger`, `economy-store` | Passed |
| Rewards | Replayed result events cannot duplicate coins | `rewards-replay` | Passed |
| Payments | Fake checkout redirects cannot grant purchases | `payments` | Passed |
| Payments | Duplicate webhooks remain idempotent | `payments` | Passed |
| Admin | Staff cannot exceed assigned permissions | `admin` | Passed |
| Moderation | Enforcement and appeals remain auditable | `moderation-review` | Passed |
| Privacy | Account erasure covers derived data | `privacy-erasure`, `privacy-restore`, `privacy-finance` | Passed |
| Backups | Restoration meets agreed recovery targets | `ops/backup/test-restore.mjs` | Local database passed · Operations blocked on representative full-site recovery against approved targets. |

**Public launch remains blocked.** The prior planning run reached 434/3,000 authenticated sockets. The warmed smoke still measured 596.61 ms chat p95 against 500 ms and one dropped iteration. Production approvals, staffing, legal and content rights, infrastructure, security review and live monitoring remain open under §§39 and 42. See the P22.5 checklist above.

## P21 completed steps

P21 — DONE_WITH_ISSUES. P20 merged in #22 at 62ab4ab. Verification used isolated synthetic data locally and in private CI. No live deployment or provider changes. The acceptance summary below supersedes interim checkpoint statuses.

- [x] P21.1 Implemented nonce CSP, response headers, reviewed cookies and CSRF, CI scans, encrypted identities and challenges with independent lookup keys. Patched effect and ws via overrides. Node 24 field and CSP smoke passed. The initial dependency audit reported one moderate finding and no high or critical findings. Gitleaks redacted history scan passed (6.59 MB). Registration, challenge and guest integration, independent synthetic backfill and idempotent rerun passed.
- P21.1 dependency checkpoint on f9164e0 — Pinned Prisma 7.10.1’s transitive mysql2 3.24.4 to 3.25.0 for GHSA-f763-mv98-7rv9. Node 24.24.0 and pnpm 11.25.0 verified the dependency path and passed the offline frozen-lockfile-only check across 24 projects using isolated manifest copies. The CI command `pnpm audit --audit-level high` exited 0 with two moderate findings, zero high and zero critical. No application code or installed modules changed in this checkpoint.
- [x] P21.2 Integrated local monitoring verified on aed67f0. All nine app dev/start scripts load the telemetry preloader. Nine loopback OTLP/Sentry identity and envelope checks and the logger redaction test (1/1) passed. The run below supersedes earlier pending Grafana and MinIO filter checks. API and realtime evidence follows. Full live traffic and external delivery remain unverified.
- A cold collector with a 192 MiB cap waited on disk I/O and refused scrapes (4/5 targets up, 9/64 panels with numeric data). A collector-first smoke with a 520 MiB cap and readiness check then returned finite results for 57/57 queries in scope. No scrape thresholds or tracked settings changed.
- Final combined run used pinned services in an isolated loopback namespace, original scrape intervals, loopback host substitutions and Grafana on 3100. All five jobs were up (lamma, availability, host, postgres and minio-media), pg_up=1, all 13 provisioned dashboards matched source, and all 64 expressions returned finite values through both Prometheus and authenticated Grafana /api/ds/query. The final TLS MinIO filter kept exactly 12 bytes and 2 objects, excluded the other bucket and retained no bucket labels. The monitoring identity could not read objects.
- Actual web health handler and API finish, postWalletMovement and markMockReconciled functions ran against synthetic inputs with mocked persistence. The API preloader exported HTTP series and 15 business event series in total. Other routes, health responses and diagnostics were fixtures, including room samples (20 ms jitter, 1% loss, 4.292446 estimated MOS, 2 visible participants). The local trace sink accepted 18 OTLP batches. No canary appeared in those batches or the collector metrics. This does not verify all nine running processes, real database business writes, WebRTC, end-to-end reconnection, durable trace storage, external Sentry delivery or SLOs. Disposable containers and synthetic credential files removed. Local results in `test-results/lamma-p21-monitor-aed67f0/integrated.json`.
- P21.2 API export on `91ddb946de991c5a53f76d9ea8be2b84233d9dfb` passed a Node 24 loopback probe against the Nest API, disposable PostgreSQL 17 and Redis, an OTLP receiver and a mock LiveKit CreateRoom endpoint. Three synthetic sessions produced 11 matching HTTP traces and histogram observations, 151 database query events and one delivery acknowledgement for two receipts of the same message. Room creation and join succeeded. A nonmember received 404 and invalid loss received 400. Only the valid sample contributed one participant, 17 ms jitter, 25 basis points of loss and a bounded MOS estimate with 75 ms RTT. No tested user, room, message, token, secret or content markers were present in the exports. Both fixtures were removed, including the initial attempt that returned 503 without the room provider. This checks persisted chat and room actions with synthetic quality input. Live media quality and external delivery remain unverified.
- P21.2 socket export on `91ddb94` passed a separate Node 24 loopback probe using the game fixture, runtime, PostgreSQL, Redis, Socket.IO gateway and three fresh authenticated connections after disconnect. Two players received one personalized snapshot each and the outsider received none. Realtime OTLP reported two sends, one failed send, one confirmation within five seconds and two unconfirmed recoveries (silent player and outsider). The tested identities, cookies, correlation and game IDs and hidden state were absent from the export. The isolated services were removed. These are functional checks at fixture scale.
- P21.2 IN_PROGRESS — Private MinIO v3 media bucket scrape and Media panels added. Synthetic Compose checks passed. On the pinned images with TLS and a metrics-only token, object reads were denied and Prometheus reported up=1, 12 bytes and 2 objects for lamma-media, excluding a separate 8-byte bucket. This measured scanner usage, independent of asset rows. First streaming seed exited 137. Tiny file uploads succeeded in a fresh disposable loopback namespace with no published ports. Both stores stopped. The live job used a 5s interval and loopback target. An implausible 386192254-second scanner age was removed afterward. Final 1m configuration passed offline promtool syntax and all three panel queries including missing data, plus policy, TLS and allowlist checks. No live rerun of the narrower filter, Grafana or environment DNS verification.
- P21.2 IN_PROGRESS — The API now estimates network MOS only from bounded audio samples with fresh selected-pair RTT. Connected clients can report visible social-room occupancy during silence. These are per-report estimates, not listener ratings or unique attendance. See decision 0042. Focused lint and strict TypeScript passed. Vitest 11/11 passed including ICE changes, silent occupancy 1→2→1, disconnection, strict payloads and authorization via loopback with mocked auth, limits and DB. Nine-service OTLP/redaction smoke exported one API MOS of 4.292446 from 50 ms RTT, 20 ms jitter and 1% loss, none for missing or invalid timing. Offline promtool verified both panel means and missing MOS data. Live WebRTC/ICE coverage, real auth/DB, Grafana and independent participant totals remain unverified.
- P21.2 IN_PROGRESS — Social rooms now sample up to 12 inbound audio tracks every 30s while connected. The API checks the voice flag, session, shared write budget, room access and active membership. Only peak sampled jitter and interval loss reach API histograms. Calls and dating excluded. Node 24 focused ESLint and strict tsc passed, 9/9 Vitest tests passed including synthetic RTC reports and a loopback client/controller with mocked session, rate limiter and DB. Nine-service OTLP/redaction smoke passed. Offline promtool returned 35 ms and 2.5000000000000004% (initial exact 2.5% fixture differed by one floating-point step). Both unchanged queries passed exact checks for the calculated rates and a 60-report/min fixture at 35 ms and 2.5%. Live WebRTC, real auth/DB integration and Grafana remain unverified. No measured MOS or active voice participant count yet.
- P21.2 IN_PROGRESS — Economy now compares each new wallet movement with the balance after the ledger trigger while holding the wallet lock. With a business telemetry subscriber this adds one indexed balance read per insert. Only fixed match/mismatch counters leave the transaction. These are pre-commit observations and can include later rollbacks. Node 24 focused ESLint and strict TypeScript passed, business-metrics Vitest 7/7 passed (mocked match, mismatch, replay and rejected debit), nine-service loopback OTLP/redaction passed and offline promtool validated the panel (10 matches, 1 mismatch, unrelated events excluded). Live PostgreSQL trigger and Grafana verification, historical reconciliation and alerting remain open.
- P21.2 IN_PROGRESS — Private availability probes use web, API and realtime `/health` every 15 seconds. `core` requires all three to respond correctly within two seconds. Node 24 `node --test scripts/test-availability.mjs` passed 1/1 using loopback fixtures. Scraped core values were 1 for healthy, 0 for outage (503, disconnect, stalled body), 0 for invalid responses, 0 for partial failure and 1 after recovery. Focused ESLint, strict TypeScript checkJs, Prettier and synthetic Compose config passed. Promtool 3.6.0 validated the scrape config and both platform expressions with synthetic samples (50% from one pass and one failure, separate scrape gap). Live stack, Grafana and monthly 99.9% acceptance remain unverified. Room quality, bucket storage and ledger discrepancies still need evidence.
- P21.2 IN_PROGRESS — Game recovery now distinguishes a client acknowledgment within five seconds of the server receiving a marked recovery request from periodic snapshot sends. The client checks the match, correlation and game view before acknowledging. Node 24 single-worker `game-recovery.test.ts` passed 3/3, including a real ephemeral loopback Socket.IO exchange with synthetic session and snapshot fixtures, the strict deadline and negative session, membership, block and restriction checks with stubbed database reads. Focused ESLint and TypeScript diagnostics passed for four TS/TSX files, `node scripts/test-telemetry.mjs` passed for nine identities and static Games dashboard labels matched the allowlist. Browser reconnect, full gateway revocation and live dashboard verification remain open.
- P21.2 IN_PROGRESS — At 06:25, direct scrapes of the pinned exporters with the configured arguments confirmed metric family prefixes. At 06:55, the internal synthetic collector, Prometheus, PostgreSQL and node exporter smoke had all three targets up, 24 traces accepted, six business event label series and nine HTTP count series. CPU, RSS, database connections, disk, RAM and network metrics were present. Local evidence in `test-results/lamma-p21-monitor-0655/partial-metrics.json` shows zero series for `pg_replication_lag`.
- Direct exporter inspection identified `pg_replication_lag_seconds`. The database panel now uses that name and passed static validation. Grafana was still migrating and refused the connection at the harness startup deadline. Dashboard runtime acceptance remains open.
- P21.2 IN_PROGRESS — Added accepted WhatsApp message timestamp to webhook arrival delay (only signed callbacks with usable timestamps), committed first-triage delay, open cases by six priorities on staff overview refresh, and Prisma query event counts without query contents. Node 24 focused ESLint and TS diagnostics passed on six TS files, 6/6 business-metrics Vitest tests passed (including synthetic provider delay and priority aggregates), nine-service loopback and four static panel checks passed. Actual DB event delivery, triage and all new panels await live checks. This supersedes the earlier provider, moderation and query instrumentation gaps.
- P21.2 IN_PROGRESS — Added 10 panels for the 30-day HTTP non-5xx share (excludes outages with no traffic), active matches, committed delivery receipts, discontinuous social recovery pages (removed senders can contribute), upload validation, pending processing poll (cap 50), latest expiration batch, purge-eligible poll (cap 10), committed payments/refunds and mock reconciliation. No new database scans. Node 24 focused ESLint and TypeScript diagnostics passed for nine TS files, four business-metrics Vitest cases passed, and scripts/test-telemetry.mjs passed nine loopback identities including invalid samples and redaction. Dashboard JSON and label checks passed. Earlier 39-query smoke predates these panels. Live verification, outage availability, provider delay, reconnect confirmation, room quality/participants, storage, ledger discrepancies, moderation and query counts remain open.
- Separately verified on e6a5bd0 by direct runs — lint and tsc passed, 310 unit tests passed and 2 skipped, 110 general integration tests passed, separate finance and restore checks passed, and all nine app builds passed.
- Open gates on e6a5bd0 — the 54-test Playwright run was interrupted with 12 failure artifacts and no final summary. Split-process load smoke failed p95 for API (543 ms vs 300 ms) and chat (1.41 s vs 500 ms).
- [x] P21.3 Local synthetic Compose rendering passed for production and staging. Added loopback HTTPS and WebSocket edge, nine private services and release-only migrations. Caddy adapt passed. Live TLS and runtime validation pending.
- [x] P21.4 Release preparation only. Separate manual main-only workflow gated by successful same-revision push CI, private revision images, staging browser smoke, production environment and rollback. Synthetic plan and rejection tests passed. Live deployment prohibited. Protected environments, reviewers and private runners unverified.
- P21.4 IN_PROGRESS — Built the unchanged release Dockerfile locally from aae95e6f5b87a703af69dcb43d182b702cdcb2c6 with BuildKit limits of 2650 MiB and 1.5 CPUs. Frozen install and Prisma generation succeeded, Turbo built 9/9 packages and Web generated 60/60 pages. Local image ID `sha256:2d91caf8c437915efbfd09fca8bd141bc5890dad1bd55c26fa5fd2602cf6ee60` (4,014,816,974 bytes). The earlier installation failure did not recur. Export took 674 seconds under high disk I/O wait.
- `node ops/test-release-image.mjs` passed on that revision with network disabled, 1 CPU and 640 MiB. Verified revision, non-root node, FFmpeg, four production features off, four mock configuration refusals and actual auth-gateway boot rejection. Disabled-provider auth-gateway, Web and Admin returned valid /health identities. Web served the marked bilingual /offline HTML and /sw.js. No browser cache simulation. Smoke container removed, image retained locally.
- Focused ESLint, strict checkJs and Prettier passed. `node ops/check-compose.mjs` validated both synthetic environments and `node ops/test-release.mjs` passed promotion, rollback and refusal checks. Playwright listed two release tests only. No image publication, runner transfer, live migrations, deployment, staging browser execution, protected approval or live rollback. CI, private runner and protected environment behavior remain unverified.
- [x] P21.5 Scripted logical restore and PITR passed in a networkless PostgreSQL 17 container. Daily dumps, archive configuration and storage versioning scripts added. External retention, key escrow and recovery objectives unverified.
- [x] P21.6 Added localized install UI and bilingual navigation-only offline fallback. Preserved opt-in push. Added @axe-core/playwright for WCAG checks on five main screens. Mobile Edge axe found no violations on the offline route. Registration from a synthetic page using the web CSP and subsequent offline navigation passed with only the fallback cached. The post-fix mobile Edge results follow below.
- P21.6 IN_PROGRESS — On `a284021`, Node 24.24.0 ran unchanged Playwright specs with mobile Edge (390×844), `--workers=1`, CI assertions enabled, no retries within a run and original timeouts. Local image `2d91caf8c437` at `aae95e6` has the same application sources. The Web release build kept production features off. Loopback-only disposable PostgreSQL, two Redis services and test-mode backends used synthetic data and mock providers. Local logs under `test-results/p21-browser-a284021/`.
- `pwa.spec.ts` passed 7/7 (46.9s) including Arabic axe checks on Home, Games, Discover, Chats and Notifications, install/offline navigation and push consent/rollback. `competition.spec.ts` passed 1/1 (18.5s) including the season journey. These results supersede the earlier partial PWA run for this browser only.
- `payments.spec.ts` timed out at line 46 (180s) with checkout disabled in the release Web build. For mock checkout, six non-production Next routes warmed to HTTP 200 but only 467 MiB of host RAM remained, so Edge did not launch. One disk-backed, lower-memory retry started with 846 MiB free and timed out at line 21 after 180s waiting for the phone field during navigation. Plus settlement, receipts, billing and refund remain unverified. No production feature was enabled.
- `games.spec.ts -g "Draw & Guess with ten players"` failed at line 554 waiting for the drawing canvas within the original 5,000 ms after Start, with a full ready lobby. One prewarmed retry (three game routes HTTP 200, 1,409 MiB host RAM free at launch) hit the original 240s test timeout at line 90 waiting for Ready. The loopback proxy observed nine socket upgrades, eight successful ready responses and 1,021 room reads (maximum 3,596 ms). No start request on retry, so no start timing or verified cause. Both journeys remain open. All fixtures removed. No assertions, throttling or application behavior changed.
- P21.4 follow-up — During setup the non-root image's `pnpm db:migrate` invocation attempted dependency installation and exited 243 in the CI/test fixture. Direct installed Prisma `migrate deploy` and the synthetic flags seed succeeded on fresh test databases. The wrapper path remains unverified.
- P21.4 local migration wrapper verified on `5695e37`. The release-only Compose command uses the installed workspace Prisma CLI with the database config, then runs the phone backfill with Node and tsx only on success. This replaces the non-root pnpm path that attempted installation. `node ops/check-compose.mjs` verified the command for both environments. `node ops/test-release.mjs` verified config → migration → service startup for promotion, migration-free rollback and refusal checks. Focused ESLint and TypeScript checkJs passed on both scripts.
- The cached non-root `aae95e6` image has unchanged migration, backfill and dependency inputs. Ran the exact command against disposable PostgreSQL 17 without external networking. An unreachable database returned P1001 and exit 1 before backfill. A fresh run applied 85 migrations. Missing lookup key exited 1 without modifying either synthetic row. Resuming converted the identity and challenge to a shared lookup index and distinct ciphertexts. Rerunning preserved both values and all 85 migrations. Fixture cleanup verified. No staging or production application, runner or external database was exercised.
- P21.6 IN_PROGRESS — Kept the device push control mounted across preference refreshes, waited for service worker readiness, rolled back newly created subscriptions after failed saves and kept opt-out retries on the device control. Node 24 focused ESLint, TypeScript diagnostics, `node scripts/test-offline.mjs` and diff checks passed. Mobile Edge (390×844, one worker, isolated loopback) passed both selected `pwa.spec.ts` cases for Arabic Notifications axe and push consent, denial, rollback, opt-out and retry. Used the real service worker with synthetic API, permission and PushManager fixtures. No live provider delivery or other browser/device checks.
- [x] P21.7 Ran the isolated k6 harness and recorded the planning and diagnostic results below. Thresholds failed. This exercises room readiness, session lists, authenticated sockets and real chat writes. Sustained active match traffic remains unverified.
- P21.7 IN_PROGRESS — A ready burst could restart in-flight room GETs on every socket notice and mutation response. The lobby now joins an active read, skips matching hints and shares a follow-up when a poll predates a change. Unversioned notices never replace HTTP state. The 1,600 ms background fallback remains. The earlier 1,021 reads over a 240s journey include polling and cannot all be attributed to duplicate notices.
- Lobby fanout and socket ready now check the bound live session, permissions, roster and blocks once under the room lock. Guest access requires a private, unclaimed seat. Match actions and snapshots still use the runtime seat checks. No cross-recipient snapshot cache, rate-limit, outbox or deadline changes. A synthetic same-room comparison measured 11 Prisma query events for separate seat + view versus 7 for the combined path, returning the same personalized view.
- Node 24 focused ESLint and TypeScript diagnostics passed on seven files. Single-worker Vitest passed 7/7 across `lobby-refresh`, `room-view` and `game-recovery`. Ten identical concurrent hints caused one read, or one follow-up after a stale poll. Disposable loopback PostgreSQL 17, Redis 7.4, REST and Socket.IO passed 6 distinct integration cases across two runs. First run 5/6 including guest claim and live socket delivery, then `game-rooms.test.ts` 4/4 after correcting the synthetic expired session's creation time to respect the database lifetime constraint. Verified reassignment, expiry, revocation, restrictions, blocks, reader/writer locks and personalized reconnect. Removed both fixtures. No new ten-player browser or k6 result. The 5s canvas assertion, Plus and original latency and socket gates remain open.
- P21.7 IN_PROGRESS — One unchanged `games.spec.ts -g "Draw & Guess with ten players"` run on `fa0f5ed` with Node 24, one mobile Edge worker, no retries and original network throttling. Used a selective Web webpack compile from tracked files, locally compiled API/realtime changes verified by container file hashes on the cached `aae95e6` image, isolated loopback PostgreSQL, Redis, worker and game runtime. All ten Ready POSTs succeeded (639–3,436 ms). Ten sockets were connected at Start, which returned 200 in 847 ms. The proxy saw ten match-bearing room reads within 2,107 ms of Start. Across 68 room GETs, proxy p95 was 3,430 ms and max 5,102 ms. These are journey observations, not k6 acceptance data.
- All ten drawing canvases passed the original 5,000 ms assertion in 3,217–3,804 ms. Artist visibility, four version changes within 2s each, report, pixel and correct-guess assertions passed. **Overall 0/1** at `games.spec.ts:94` after 55s waiting for the results heading. The host snapshot showed Next 404. The scratch build omitted the tracked `/results/[id]` destination used by `play.tsx` after RESULTS_PERSISTED. Include and preflight that route before the next authorized run. Results UI remains unverified. No rerun or product/test changes. Local evidence under `test-results/p21-draw-fa0f5ed/p21-edge-e5371081d-draw*`.
- Separate unchanged `payments.spec.ts` (CI receipt assertion enabled, one Edge worker) failed 0/1 at line 21 after 180s waiting for the phone field while navigation was pending. The loopback fixture forwarded Next development and realtime upgrades on their respective ports. Six prewarmed routes returned HTTP 200 with mock providers and no production features enabled. Host memory fell from 997 MiB free at launch to 536 MiB sampled during the attempt. Cause unconfirmed. Checkout, settlement, receipts, renewal and refund were not reached. Local log `test-results/p21-draw-fa0f5ed/p21-edge-887aad90b-payments.log`. Both disposable stacks and scratch Web builds removed.
- P21.7 — **Draw & Guess passed 1/1** on `0b8a3b6` (2.1 min, `games.spec.ts -g "Draw & Guess with ten players"`, Node 24, one mobile Edge worker, original throttling, no retries). The first setup stopped before Edge at 889 MiB free. Serving the same Web build inside the disposable Docker VM left 1,252 MiB free at launch. Verified the build ID, server module hashes, 15 client scripts and HTTP 200 for the game, create, lobby and results routes. This resolves the earlier scratch 404 for this journey.
- All ten Ready writes returned 200. Start took 532 ms with ten sockets. Ten canvas assertions completed in 3,325–4,159 ms within the original 5s. The drawing, report and guess checks passed and the results heading appeared in 43,632 ms within 55s. Only the host wins the existing Promise.any Start race. Losing clicks on non-host pages are expected. Across 67 room GETs, loopback proxy p95 was 7,292 ms and max 9,662 ms. This remains a latency concern, separate from the k6 gate. Removed the fixture. Local log `test-results/p21-browser-0b8a3b6/p21-edge-cce6e058f-draw.log`.
- P21.6 — **Arabic Plus mock checkout passed 1/1** on `31a3025` (same application as `0b8a3b6`). The unchanged `payments.spec.ts` took 20.9s (23.5s run) with Node 24, one mobile Edge worker, CI receipts enabled, original 180s test and 5s registration field limits, zero Playwright retries. Covered phone verification, locked registration number, email confirmation, pending and paid credit order, receipt, Plus activation, renewal cancellation, profile theme, refund, membership expiry and offline feedback.
- The first development setup lost a warmup connection. Direct Next development hydration later succeeded, but that test failed at line 25 on the transition to registration (23.5s). To remove dev compilation from the timed journey, precompiled the nine tracked routes plus health in a network-disabled container with providers disabled. Served the build through Next in an isolated `NODE_ENV=test` harness with synthetic mock services, production defaults checked off and no application or assertion edits. Corrected a synchronous preflight that blocked its own proxy before the final run.
- Verified all nine HTTP routes, checkout navigation, build ID and 21 client scripts. A separate Edge probe saw bootstrap 200 and an editable phone field in 3,153 ms with no failed requests or CSP blocks. One unclassified console error remains unexplained. The synthetic journey passed through the real loopback API, worker and realtime stack. Removed fixtures and scratch builds. Local log `test-results/p21-browser-0b8a3b6/p21-edge-eb5412ed0-payments.log`. This closes the two targeted browser regressions for the prebuilt mobile Edge context only. Full suites, load thresholds, migration wrapper and CI remain open.
- P21.7 IN_PROGRESS — Room views now share a read lock and reuse the authorized roster. Mutations and guest-session validation retain exclusive locks. Room and runtime metadata reads use parameterized joins. On Node 24, focused ESLint and TypeScript checks passed for four files and `room-view.test.ts` passed. Five targeted integration cases passed across two single-worker runs on disposable loopback PostgreSQL 17 and Redis 7.4. The first run passed the reader/writer and block regression, capacity/host controls and runtime fencing. Guest registration and missing-content rejection passed on rerun after fixing synthetic key formatting and seeding the game catalog. No latency or load result inferred.
- P21.7 IN_PROGRESS — Narrowed session and chat recipient reads and combined rate-limit admission queries while keeping device-before-subject locks, a fresh post-lock snapshot, account signals, membership checks and transactional outbox writes. Node 24 focused ESLint and TypeScript diagnostics passed on six files. Single-worker Vitest passed 5/5 on disposable loopback PostgreSQL 17 and Redis 7.4 (`risk`, `safety-risk-signals`, `auth-api`, `messaging`, `chat-actions`). This covered concurrent device and subject budgets, session revocation, scoped signals, encrypted idempotent sends, blocked and restricted recipients, mutes and opt-in receipts. Load thresholds remain open.
- P21.7 IN_PROGRESS — Realtime admission and one-second revalidation use fresh session/account reads. Guest sockets also require an active, unclaimed seat on both paths. The 2.5-second fail-closed cutoff remains. Presence checks public visibility before enumerating viewers and still checks both block directions. Node 24 focused ESLint and TS diagnostics passed. Four selected `realtime.test.ts` cases passed (three filtered out) with one worker and disposable loopback PostgreSQL, Redis and Socket.IO. Covered origin and session rejection, logout, expiry, identity reassignment, revoked feature access, seat removal, unaffected peers and cross-tab presence privacy. No new load measurement.

### P21 load evidence

#### P21.7 · Ready transaction and bounded k6 comparison · IN_PROGRESS

At `5b12dce`, Node 24.24.0 and Windows k6 2.4.0 ran the unchanged `tests/load/local.js` smoke on a four-logical-CPU, 8 GB laptop. Each measured workload used 40 synthetic accounts, 4 socket VUs × 10 (35 ms spacing, 4 s hold), 40 session reads on 2 VUs, 16 readiness writes on 2 VUs across 4 rooms and 6 chat writes/s for 5s (3–8 VUs). Each fixture used disposable loopback PostgreSQL 17 and Redis 7.4, mock providers and no simultaneous build or browser test.

| Smoke | Session p95 | Chat p95 | Ready p95 | Authenticated and held | Checks passed | HTTP failures | Dropped |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock `scripts/local-load.ts smoke` | 378.51 ms | 2.83 s | 2.57 s | 40/40 | 117/117 | 0/77 | 10 |
| Separate API and realtime processes, cold | 319.92 ms | 2.36 s | 2.28 s | 40/40 | 120/120 | 0/80 | 7 |
| Separate processes, warmed before fix | 330.56 ms | 1.07 s | 1.07 s | 40/40 | 125/125 | 0/85 | 2 |
| Separate processes, warmed after fix | 149.64 ms | 596.61 ms | 874.25 ms | 40/40 | 125/125 | 0/85 | 1 |

All four failed. The last comparison met API <300 ms but missed chat <500 ms and zero drops (k6 exit 99). Dropped work is excluded from successful checks. Separate-process diagnostics ran the compiled Nest and Socket.IO entry points alongside PostgreSQL inside the Docker VM with the generator on Windows. The fixture launcher used those verified loopback ports instead of starting both servers in the seed process. Warmups used one separate synthetic request per operation and one socket before fresh measured accounts. Local reports are under `test-results/p21-load-5b12dce/` (d204bb1db, 7d69178a1, a25049879, c88ef1238). Two other setups stopped before load at startup or argument validation. Verified cleanup.

Ready now validates the settings and roster once under the exclusive lock, checks the active seat and its owner at update, and returns the saved readiness with a transactional outbox notice. Focused ESLint and TypeScript diagnostics passed on three files. Single-worker Vitest passed 2/2 room-view units and 6/6 integration cases across game-rooms, game-guests and game-sockets, including serialized responses, outbox counts, blocked access, revocation and actual socket delivery.

The two warm runs handled the same 40 reads, 16 Ready writes and 29 chat writes. API-side Prisma query events fell from 991 to 959. PostgreSQL statements mentioning game rooms fell from 206 to 190 and their summed execution time from 878.3 to 556.8 ms, including fixture setup. Host conditions varied, so latency differences cannot be attributed solely to the patch. After the fix, requests starting in the first second had server-side chat durations up to 789 ms, versus at most 223 ms in subsequent seconds. Host CPU sampled every 500 ms peaked at 98%, free memory reached a minimum of 2,141 MiB, and one sample showed a database lock wait. API event-loop delay p95 was 17 ms. These observations warrant profiling initial concurrent DB and socket traffic on dedicated hardware. No proof of a hardware-only cause. The 3,000-socket planning workload was not repeated after the failed small smoke. Planning acceptance and sustained match traffic remain unverified.

#### Checklist item 3 · 2026-12-22 · BLOCKED before traffic

- On 39bd257, Node 24.24.0 and k6 2.4.0 were available. The unchanged harness binds Nest HTTP and Socket.IO to ephemeral 127.0.0.1 ports. Preflight GET http://127.0.0.1:62275/health returned 200. Disposable PostgreSQL 17 on 127.0.0.1:25432 had 85 migrations and zero users. Both Redis 7.4 instances on 127.0.0.1 ports 26379 and 26380 returned PONG. Providers were mocked.
- Baseline before smoke on four logical CPUs: 3–21% host CPU, 2,098–2,147 MiB available RAM, 60–61% committed, disk queue zero, 16–98% disk idle, 0–1 KiB/s network receive. C and E had 45.7 and 151.5 GiB free. No concurrent typecheck, browser suite, download or catalog scan was detected.
- The monitor stopped the launcher at 00:20:06 UTC+02 during the first smoke attempt. Defender (MsMpEng) reached 57 on the Windows per-process CPU counter (100 per logical CPU), exceeding the conservative background activity limit of 35. This does not establish a scheduled scan. Host CPU peaked at 68%, available memory bottomed at 1,962 MiB, and disk queue stayed zero. The user’s processes and protection settings were unchanged.
- After stopping, the synthetic user count was still zero. k6 produced no traffic summary. Chat p95 (target <500 ms), authenticated sockets (target 3,000), retention, errors and dropped iterations are all **unmeasured**. No planning run or retry. Stopped the three temporary containers.
- Intended sequential stages: smoke with 40 users (4 socket VUs × 10, 35 ms spacing, 4 s hold), 40 session reads on 2 VUs, 16 room intents on 2 VUs and 6 chats/s for 5 s. Planning with 3,000 users (10 socket VUs × 300, 80 ms spacing, 45 s hold), 3,000 reads on 6 VUs, 900 intents across 225 rooms on 4 VUs and 6 chats/s for 60 s. Scenarios run together within each stage. Both chat schedules allocate 3–8 VUs. All original thresholds stand, including zero drops.

#### Earlier mixed-load runs

- Node 24.24.0 and k6 2.4.0 on a shared 8 GB Windows host, Docker PostgreSQL 17 in memory and queue/cache Redis on loopback. The harness created synthetic fixtures and invoked the actual Nest app and Socket.IO gateway. A workspace typecheck overlapped part of the planning run.
- Smoke used 40 accounts and four four-seat rooms. All 110 functional checks passed and all 40 sockets authenticated. p95 times were 1.14 s for session lists, 3.59 s for room readiness and 4.64 s for chat. 17 iterations dropped.
- Planning attempted 3,000 socket sessions, 3,000 session lists, 900 readiness intents in 225 rooms and six chat writes/s for 60 seconds (500,000/day rounded up). k6 exited 99. 434 sockets authenticated and 1,945 of 4,732 checks passed. 42 of 1,732 HTTP requests failed. 2,529 iterations dropped. p95 was 1.12 s for sessions, 5.69 s for room readiness and 9.99 s for chat. Both the 300 ms API and 500 ms chat objectives failed.
- Slow chat writes and socket admission were the clearest bottlenecks. A concurrent-query warning from pg and host memory pressure were observed. Attribution requires isolated tracing of the database pool and gateway before sizing. These numbers are local results, not production capacity estimates.

### P21 acceptance and blockers

- **Scripted restore passed.** [Foundation on 8953190bfd66ed2b2f35f7c7b292e776b65aafa4](https://github.com/ahmedbahet/lamma/actions/runs/52086809903) repeated the backup drill, including PITR across the target boundary.
- **Load reporting complete. Capacity failed.** The planning run authenticated 434 of 3,000 sockets and dropped 2,529 iterations. It overlapped typecheck. After reducing redundant room queries, the warmed 40-socket diagnostic still dropped one iteration and chat p95 was 596.61 ms against 500 ms. CPU peaked at 98%. The phase requires recording results and bottlenecks. Production latency, sustained gameplay and capacity remain unverified.
- **Scans passed the required severity gate.** Foundation found no secrets in Git history and two moderate dependency findings, zero high and zero critical. Review the moderate advisories before release.
- **Finish checks passed on the revision above.** Frozen install, lint, typecheck, 334 unit tests, telemetry, offline, Compose, release checks, migrations, 114 integration tests, nine service health probes, four focused browser checks, 56 full browser cases across two shards and nine builds passed. The health harness terminates the development processes after all nine respond successfully.
- **Two gated privacy tests passed separately** on `8953190` with fresh disposable loopback databases, Redis, MinIO and mock payments. CI skips these on its ordinary database. Reusing the finance database for the restore test failed twice, with the diagnostic run reporting `PRIVACY_REGISTER_MISMATCH` at sealing. Finance fixture teardown deletes the user and cascades to its public request while the separate register persists. Restore correctly refused the inconsistent fixture. Run these drills on independent databases. All local fixtures were disposed of.
- **Release remains on hold.** Validate the private runners, environment protections and human review, TLS, backup retention and external recovery, live media and telemetry delivery, provider approvals and capacity before launch. No image publication, staging or production deployment, or production feature enablement was performed. The manual release workflow requires a successful main push run for its exact revision.

#### Earlier checks and superseded results

- [Foundation on 91ddb94](https://github.com/ahmedbahet/lamma/actions/runs/52083645347) passed the history and high-severity dependency scans, lint, types, unit, telemetry, offline, Compose, release, restore, migration, integration, health and focused browser steps. The full run passed 55/56. Next reported a memory-triggered restart and Chromium received a connection refusal on `/friends` in the social test. Build was skipped. CI now runs two sequential Playwright shards with fresh development servers. Node 24 enumerated the same 56 tests exactly once (28 + 28). CI unit checks passed 4/4, focused ESLint and strict typecheck passed. No retries or threshold changes.

- P21.6 item 2 passed on /notifications with Node 24 and one mobile Edge worker. A mocked inbox verified one visible h1 and its localized accessible name during Arabic loading and denial, then English denial and empty results after retry. Axe page-has-heading-one, empty-heading and heading-order passed in both locales. Focused lint and typecheck passed.

- P21.6 title fix passed on Home, Games, Discover and Chats in mobile Edge with Node 24. Playwright checked the Arabic document-title rule and exact Arabic and English titles. Focused lint and typecheck passed.
- P21.6 Chats mobile overlap fixed by keeping the inbox toolbar out of the fixed shell header styles. Node 24 + Edge at 390×844, one worker, page-titles.spec.ts --grep /chats passed both pointer language switches (RTL and LTR) and Create Group navigation. Focused ESLint and TypeScript diagnostics passed.
- P21.6 IN_PROGRESS — Direct synthetic PWA run on 6d3196f completed with 4 passed and 2 failed in 5.4 minutes (`test-results/lamma-p21-pwa-082605/pwa.log`). Games, Discover and Chats accessibility and install/offline passed. Home timed out after 60 seconds during `browserContext.newPage` before assertions. Notifications failed axe `document-title`. Added Notifications to the localized shell title and page title regression. Browser verification pending.

- Scripted restore passed on synthetic data. The native PostgreSQL WAL drill recovered the selected point and the logical dump restored to an empty database. No external store or production recovery was exercised.
- Load results recorded. Performance thresholds failed. Dependency scan after installing axe had zero high/critical findings and one moderate. Redacted history scan was clean. A second redacted Gitleaks scan of all P21 patches through 67a8cb1 passed.
- Local seeding passed unchanged outside the sandbox after a 5,132 ms transaction timeout and two Windows profile lookup failures (ENOMEM). Migrations succeeded on both isolated databases. Image build stopped during dependency installation due to memory pressure. No deployment, flag enablement or image publication.
- Workspace lint and incremental typecheck passed. Three focused unit checks and the registration, challenge contention and guest integration tests passed. Both moderation tests passed on rerun with LiveKit restored. Service worker VM cache checks passed. The full integration, build and browser suites remain outstanding.

- Full unit run passed 308, skipped two and failed one CI trigger assertion. Separated manual releases from CI without weakening that assertion. Both original CI tests and the new promotion gate test passed on rerun. The complete suite was not rerun. Playwright listed six PWA and two release journeys. These were not executed.
- The local P21 containers were stopped. The in-memory database was disposed of. No changes were made to the original checkout.

### Capacity follow-up

- Before any capacity sign-off, repeat the unchanged planning workload with the generator isolated from the application and database. Include sustained match traffic and distinguish dropped iterations from completed requests.
- The isolated load harness needs a fresh loopback database named lamma_p21_load and mock providers. The local tests used an ephemeral PostgreSQL 17 container on port 15432. Recreate it and reapply migrations before resuming.

## P20 completed steps

P20 — DONE_WITH_ISSUES. P19 merged in #21. Local and remote main verified at b53cb11.

- [x] P20.1 Separate credentials, verified passkey plus single-use TOTP, ten-minute sessions and role matrix. Reused workspace client, validation, permissions, localization, tokens, browser WebAuthn, fonts, Query and forms for the staff UI.
- [x] P20.2 Added transaction-bound staff session and role guards, navigation and audit logs. Matrix tests cover all eight roles.
- [x] P20.3 Added 21 localized sections with scoped metadata, question review, emergency room end, mock refunds and reconciliation. All 168 HTTP matrix cases passed. Some sections provide read-only oversight.
- [x] P20.4 Concurrent role approval commits once, returns DENIED on replay and revokes prior sessions. Fixed the wallet UUID and verified a single correction and aggregate-only export.
- [x] P20.5 Synthetic counts and cache refresh passed in a rolled-back transaction. Live availability and causal invitation attribution remain partial.

### P20 acceptance

- **Role isolation passed.** All 168 combinations of eight roles and 21 sections, navigation, 45 forbidden command combinations and 24 proposal combinations were checked. Unassigned account reads returned no records. Staff sessions, origin checks, revocation and access audit checks passed.
- **Private message isolation passed.** The mobile Arabic Edge journey used a virtual passkey and TOTP, opened all 21 sections and one message case, checked for synthetic plaintext, conversation ID and ciphertext, verified audit coverage and signed out. The test uses the built admin UI and local mock API. Run with `pnpm exec playwright test --config tests/admin/playwright.config.ts`.
- **Approval diagnosis.** The first run lost a database connection. The retry reached Prisma commit at 5,243 ms under concurrent build and test load. The unchanged focused test passed in 2.85 seconds. Repeated concurrency checks explicitly require DENIED on the losing transaction. There is no evidence of a persistent lock. The exact source of the original delay was not instrumented. Production deadlines and MFA are unchanged.
- **Analytics.** A repeatable-read test forced snapshot invalidation, checked caching and verified exact deltas for two users, one friendship, one reciprocal chat and two meaningful interactions. The synthetic transaction rolled back. No identifying fields were returned.

### P20 finish checks

- Node 24 workspace lint and typecheck passed, followed by lint of the changed files and an incremental typecheck. All nine builds passed (two cached), then the affected API rebuilt successfully. The unit run passed 306 tests and skipped two FFmpeg checks. Both passed separately with synthetic media.
- The initial integration run passed 70, failed 37 and skipped two. The original development database had one game definition, payment tests lacked an explicit database URL and several tests timed out. The expanded admin HTTP test passed separately. All other 36 failures passed when selected by name against a freshly migrated and seeded local database with explicit mock configuration. Four already passing cases in those files were excluded. Across runs, 112 distinct integration cases passed including the three new cases below.
- The two skipped financial privacy and restore tests passed in separate disposable databases. Three new approval and metrics integration tests passed. A separate local mock checkout, refund replay and reconciliation returned one refund and two audited requests.
- Playwright passed one mobile Edge journey against the built admin application. The first run matched an alert outside the application. The final check scopes alerts to the admin main element.

- Staff enrollment and object assignments require provisioning. Some sections are read-only. Live availability and invitation attribution remain partial. Exports are restricted to account-status totals. Production provider approvals and flags are unchanged.

## P19 completed steps

- [x] 1. Reports from every surface with categories, reports and report evidence.
  Local Compose migrations, direct report authorization, historical backfill, story and game projection, guest privacy and private socket confirmation passed. The socket run needed a longer fixture deadline on Windows, and the guest projection fixture now creates the required parent session.
- [x] 2. Moderation cases, decisions, enforcement actions, appeals, assignments, audit logs and priorities.
  Synthetic PostgreSQL and HTTP checks passed for concurrent case intake, MFA-scoped queue and evidence access, audited decisions, enforcement records and affected-account appeals. Game attribution verifies the registered seat for the evidence round. Staff grant provisioning remains an operational dependency.
- [x] 3. Enforcement in permissions and live disconnection.
  Staff decisions apply expiring restrictions, revoke suspended or removed account sessions, close affected calls and owned rooms, and enqueue participant removals. Focused PostgreSQL/HTTP/Redis/LiveKit checks passed for expiry, call-close delivery, room-eviction intent, open Socket.IO disconnection, suspended appeals, independent reversal and fresh login. Assigned staff can remove reported messages, rooms, stories, posts and gallery photos. Profile, account and game reports support account sanctions. A separate browser check verified that removing a connected LiveKit listener stopped playback.
- [x] 4. Risk signals and AI-assist interface.
  Account-scoped rate-limit denials and repeated public community text produce deduplicated signals. Ranked collusion signals remain intact. MFA-assigned evidence reads may show recent signal categories and, outside production, a mock Arabic/Franco-Arabic language hint for public posts. Hints never apply enforcement. Additive migrations, scoped lint, typecheck and the focused synthetic PostgreSQL/HTTP risk test passed.
- [x] 5. Settings categories and blocked-accounts management within session 1 scope.
  Local PostgreSQL and HTTP verified recipient preferences on friend requests, chats, calls and room invitations, including receipt hiding on subsequent reads. Defaults preserve existing allow rules and receipts require conversation opt-in. Profile visibility and browser-local device preferences are wired. Development email replacement now verifies a session-bound challenge and password, preserves the old address on failure, and rotates sessions on success. The focused synthetic HTTP test passed. Production contact flows and approved legal copy remain pending.
- [x] 6. Development privacy rights workflows and policy acceptances.
  Reauthenticated development requests disable access, hide profiles, search results and authored chat history, and stop subscription renewal. The six-calendar-month worker erases scoped account, dating, support, activity, media, presence and notification data, including pending actor-linked jobs. Recent-MFA administrators can expedite it with an audit entry. Synthetic HTTP/PostgreSQL/MinIO/Redis tests passed for scheduled eligibility, audited expedition, waiting for signed uploads to expire, idempotency, and removal of the fixture's data and jobs. The chat-media upload and link check also passed. Shared references use a tombstone. [Privacy request storage](decisions/0037-privacy-requests.md)
  - Development shared exports check the reauthenticated session for ten minutes and project only currently accessible authored messages, posts, reactions and owner-only expiring attachment links. Shared plaintext is never stored in the job. Scoped lint, typecheck and two local integration tests passed (privacy rights and shared export), including hidden history, evidence and peer exclusions, private media delivery, membership revocation and expiry.
  - Development financial erasure removes optional contact, receipt and mock observation data. Orders and wallets move to a non-login reference for reconciliation. Linkable references remain restricted personal data. Scoped lint, typecheck and both disposable finance and erasure integration tests passed. A 100-credit purchase and 25-credit reversal retained the same ledger and balance through erasure. A pending 75-credit reversal then reconciled once, including duplicate delivery.
  - [Development restore](decisions/0038-development-restore.md) keeps a protected deletion register outside the public data and media snapshot. Scoped lint, typecheck and the isolated restore integration test passed. The finance and erasure integration tests also passed after the worker changes. A mismatched snapshot stayed closed. Successful replay denied password login and old sessions for completed and pending accounts, hid both from search, removed restored media and presence, and preserved the original pending deadline and audited early deletion. The supported scope is a same-lineage logical restore on disposable localhost services. Whole-cluster recovery and production legal and retention approvals remain outside this check.
- [x] 7. Support articles, tickets, attachments, status, appeals and payment disputes.
  Synthetic PostgreSQL, HTTP and MinIO checks passed for idempotent tickets and replies, ownership, staff assignments, signed image retrieval, access revocation and audit records. A support-specific link schema fixes the previously rejected attachment link. Localized support and account appeals are available under /settings/support. Staff provisioning remains an operational dependency.

Session 1 verification used the isolated Compose environment in [Architecture](ARCHITECTURE.md). All 70 migrations and 13 focused PostgreSQL, Redis, HTTP, socket and MinIO integration cases passed after targeted fixture and attachment fixes. The command `pnpm exec playwright test tests/e2e/p19-session1.spec.ts --project=chromium --reporter=dot` could not start the Windows servers in the sandbox (`uv_os_get_passwd ENOMEM`). A retry outside the sandbox reached the backend health endpoints, but the web server on port 3000 exceeded Playwright's 120-second startup deadline. The browser journey did not run, and live device selection remains unverified. Staff MFA grants and support assignments require approved operational provisioning.

After direct approval, Next returned HTTP 200 on loopback and all 78 migrations applied to a disposable PostgreSQL database. The consolidated Chromium run of `tests/e2e/p19-session1.spec.ts` and `tests/e2e/p19-session2.spec.ts` used one worker and recorded 0 passed, 3 failed, 0 skipped. Settings could not load the friend-request control and privacy timed out before export. On port 3000, the settings, privacy, support and moderation API probes returned 404. The same unauthenticated requests reached Nest on port 4000 and returned 403. The Next rewrite list omits `settings`, `support` and `moderation`. The suspended-appeal case stopped before navigation because its synthetic report fixture omitted the actor required by `safety_report_actor_check`. Live participant playback remains unverified.

The follow-up added Next API rewrites for settings, support and moderation and a separate active synthetic reporter with scoped cleanup. Authorization checks and browser assertions are unchanged. Scoped ESLint and TypeScript passed. On Node 24 with loopback services, mock providers, 78 migrations in a fresh database and isolated Redis slots, both P19 Chromium files together passed 3/3 with one worker (0 failed, 0 skipped). This covered preference persistence, support tickets, export and deletion confirmation, and a signed-out suspension appeal. A separate LiveKit check timed out creating a room. After the suites exited, LiveKit health returned 200 and room creation succeeded, but the listener timed out during signaling before playback. Verify local browser signaling and repeat the synthetic audio removal check before claiming playback stops.

The playback-only check at `fb055f2` passed on `127.0.0.1:7880` after correcting a local harness fetch failure. Two synthetic LiveKit identities joined one disposable room in separate headless Edge contexts. Both WebSocket upgrades returned 101. The publisher switched from 660 Hz to 880 Hz. The listener's unmuted, playing audio element measured 662 Hz at 0.52 s and 879 Hz at 1.34 s. Removing the listener through Lamma's LiveKit adapter ended playback while the publisher remained connected with a live source. The room was closed. This exercised browser audio playback and direct participant removal only. No physical audio device or end-to-end staff action was tested in this check.

### P19 acceptance

Final local checks on Node 24 passed lint, typecheck and all nine build tasks (three cached). The unit run passed 294 tests and skipped two CI-only FFmpeg cases. Both passed separately, with voice conversion passing on an isolated rerun after a timeout. The main integration run passed 105 tests with one tournament timeout. That test passed alone at its original deadline, and the finance and restore cases passed in separate disposable databases. Overall, 296 distinct unit tests and 108 integration tests passed across runs. P19 lists no additional E2E journeys. The earlier three Chromium passes and LiveKit playback result are preserved above. The subsequent shared-export download was covered through HTTP and storage, without a new browser run.

- **Passed locally — erasure.** After confirmed deletion and the upload-expiry check, the synthetic user's profile, credentials and scoped records were gone from PostgreSQL. MinIO no longer held the media or quarantine objects. Search and profile lookup returned no account. Redis presence and expiry entries were absent. Restricted financial references and shared tombstones remain as documented above.
- **Passed locally — immediate suspension.** The focused moderation integration test verified that an active session lost access and its open authenticated Socket.IO connection closed on suspension. Calls ended and room removal was queued. The separate LiveKit test verified playback stopped on direct participant removal.

## P18 completed steps

- [x] 1. Age-assurance provider and records. Require opt-in, safety acknowledgement and passed assurance. — Seven unit checks, the PostgreSQL HTTP enrollment test, lint and typecheck passed.
- [x] 2. Dating profiles and preferences, gallery photos and approximate location. — Validated private profile and preference writes, gallery ownership, deletion and public-profile isolation. Three focused checks, lint and typecheck passed.
- [x] 3. Eligible discovery and compatibility ranking with confidence for missing answers. — Verified the discovery exclusions, ranking and signed photo revocation over HTTP. Two PostgreSQL integration checks, lint and typecheck passed.
- [x] 4. Private likes and passes, canonical mutual matching and unmatch. — Simultaneous mixed-case likes and retries yielded one match and two private notices. Unmatch preserved the friendship. Focused PostgreSQL checks, lint and typecheck passed.
- [x] 5. Private secret crushes, five-slot limit and mutual matching. — HTTP fuzzing compared free and Plus visibility across Dating, profiles, search, home, notifications and realtime. Slot, replay, replacement and mutual concurrency checks, lint and typecheck passed.
- [x] 6. Compatibility questionnaire and anonymous, consent-gated blind dates. — Verified questionnaire confidence, three anonymous Compatibility rounds, scoped conversation and reporting, and reveal after two final approvals. Six unit checks, two PostgreSQL integration checks, lint and typecheck passed.
- [x] 7. Dating conversations and speed-dating rooms. — Tested mutual chat consent, encrypted storage, report and unmatch, scoped audio grants, and revocation after block or opt-out. Four PostgreSQL HTTP checks, lint and typecheck passed.
- [x] 8. Feature-gated dating routes and localized journeys. — Verified Arabic mobile onboarding, profile and preference edits, crush withdrawal, mutual likes, private chat and anonymous reveal. English, offline feedback, shell regression, lint and typecheck passed.

## P18 acceptance

- Concurrent mutual likes and mixed-case retries created exactly one canonical match and one private notice per person.
- HTTP fuzzing verified one-sided crushes and likes stayed private across Dating, the public profile, search, home, notifications, realtime and Plus views.
- Discovery excluded accounts without assurance or opt-in, suspended accounts, blocks in both directions, hidden profiles and incompatible preferences. Signed photos stopped working after a block.
- Local lint, typecheck, 242 unit tests, eight focused P18 integration tests, two mobile Dating journeys, the shell regression and all nine builds passed. Two unit tests were skipped. The built production web hid Dating, and six Dating API probes returned 404 for an authenticated synthetic adult.
- The Windows all-integration run had failures, including missing loopback media services and fixture assertions. The clean Linux Foundation run passed lint, typecheck, unit and Compose-backed integration tests, service smoke checks, Chromium and WebKit Playwright, and build. [CI run on the implementation commit](https://github.com/ahmedbahet/lamma/actions/runs/50355574154)
- Development testing used the mock provider and synthetic adults for final database-backed verification. Production dating remains disabled pending vendor and legal review, and staff report handling remains pending.

## P17 completed steps

- [x] 1. Payment provider interface, development mock and fixture-only Paymob hosted-checkout adapter. Two focused tests passed for signing, tampering, the hosted checkout contract and production mock refusal. Live Paymob wiring remains blocked on merchant approval.
- [x] 2. Persisted priced orders, attempts, webhook receipts and refunds. Fresh PostgreSQL migration and authenticated HTTP tests passed for concurrent idempotency, account isolation and read-only forged returns. OpenAPI, focused lint and typecheck passed.
- [x] 3. Signed mock settlement, atomic credit grants and proportional reversals, deduplicated receipts, and scheduled BullMQ reconciliation. PostgreSQL tests passed for invalid signatures and amounts, replays, partial and full refunds, and concurrent recovery after a missed callback. Migration, provider tests, lint and typecheck passed.
- [x] 4. Monthly and annual Plus terms, renewal controls, grace and revocation. PostgreSQL tests passed for stacking terms, cancel replay, refunded coverage, benefit denial and continued access to basic discovery. UTC calendar fixtures, migration, OpenAPI, lint and typecheck passed.
- [x] 5. Localized Plus, checkout, orders and billing routes, with a bilingual mock receipt outbox. Four PostgreSQL integration tests and the Arabic mobile Edge checkout and refund journey passed. OpenAPI, focused UI and backend tests, lint and typecheck passed.
- [x] 6. Mock payments default on in development and fail closed when disabled or in production. Config unit tests, five focused PostgreSQL tests, lint and typecheck passed. The private workflow uses its disposable Compose settings for the payment fixtures.

## P17 acceptance

- A forged browser return left the order pending. Competing signed callbacks credited the wallet once. Reconciliation settled a missed callback and repeated reconciliation left the balance unchanged.
- Partial and full refunds created compensating wallet entries. A full Plus refund revoked the refunded term and its benefits. Verified monthly and annual terms, early renewal, cancellation, three-day grace, and one bilingual mock receipt for a verified address.
- Local lint, typecheck, 236 unit tests, five focused PostgreSQL integration tests, all nine uncached builds and the Arabic mobile Edge journey passed. Two unit tests were skipped locally.
- Private CI on `919658d` passed lint, typecheck, 238 unit tests, 83 Compose integration tests, service health checks and 37 browser journeys, including P17 and scheduled receipt delivery. The existing Stories viewer case timed out waiting for a caption. [Code checkpoint workflow](https://github.com/ahmedbahet/lamma/actions/runs/50297612843)
- Production payments are off. Paymob was tested with fixtures. Merchant approval, commercial and refund terms, live provider verification and production email delivery remain open. Mock prices are illustrative. [Development payment policy](decisions/0030-mock-payments.md)

## P16 completed steps

- [x] 1. Separate earned-coin and purchased-credit wallets, immutable transactions, and atomic ledger updates. PostgreSQL migration and the focused ledger integration test passed, including competing debits, replay, reconciliation and private stream delivery. Focused lint and typecheck passed.
- [x] 2. XP events and versioned level curve. Added canonical XP source keys and profile progression. Focused curve test, PostgreSQL migration, lint and typecheck passed.
- [x] 3. Verified outbox rewards with daily caps, replay protection and anti-farming. Narrow PostgreSQL replay and reconciliation test, Cairo day-boundary unit test, migration, lint and typecheck passed. Tournament payouts default to zero pending configuration and dispute finality.
- [x] 4. Achievement and mission definitions, progress and claims. Verified signed-in HTTP progress, competing claims, history pagination and account isolation in PostgreSQL. Migration, OpenAPI generation, lint and typecheck passed.
- [x] 5. Versioned coin catalog, inventory, entitlements and restricted profile cosmetics. PostgreSQL HTTP acceptance passed for parallel overspend, replay, price validation, account-owned equip and reconciliation of every wallet. OpenAPI, lint and typecheck passed.
- [x] 6. Cosmetic gifts through chat. PostgreSQL HTTP tests passed for replay, accepted direct chat, blocks, outsider denial, insufficient funds and cosmetic delivery. Migration, OpenAPI, lint and typecheck passed.
- [x] 7. Store, wallet, rewards, missions and inventory screens, with live header balance. Added Arabic and English screens, chat gift controls and profile cosmetics. Two focused UI tests, lint and typecheck passed. Registered the Arabic mobile journey for private CI.

## P16 acceptance

- Node 24 local lint, typecheck, 231 unit tests, five focused PostgreSQL integration tests and all nine uncached app builds passed. Two unit tests were skipped locally.
- Private CI passed lint, typecheck, unit and Compose integration suites, service health checks, 37 browser journeys and all nine builds on `bacab09`. The first full browser run timed out in the existing Bluff Master journey. All 37 passed on the exact same code in attempt two. [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/50251136323/attempts/2)
- Two simultaneous HTTP purchases competed for a single usable balance. One succeeded and one returned insufficient coins. Replay returned the original inventory entry, while a stale quote and an attempt to equip another account's item were rejected.
- Three finish events for the same persisted match granted XP and coins once per eligible participant. Tests checked repeated-opponent limits, results without sufficient participation, and first verified onboarding. A reconciliation query found zero balance discrepancies across every wallet.
- Parallel mission claims produced one payout. Gifts delivered one item to the recipient's inventory and debited the sender once. Tests covered outsiders, pending conversations, non-giftable items, account blocks and insufficient coins.
- The Arabic mobile journey verified live wallet updates, mission claims, the rewards and store screens, equipping a cosmetic on the profile, gift delivery across two sessions and offline feedback.
- Tournament winner payouts default to zero while payout configuration and dispute finality are open. Catalog prices are illustrative. [Virtual economy decisions](decisions/0029-virtual-progression.md)

## P15 completed steps

- [x] 1. `player_ratings`, `rating_history`, `battle_matches`, `seasons`, `leaderboard_entries`; Elo (K configurable, default 32), provisional ratings, per-game ratings, rank tiers from §12.3. - Added the competitive schema and configurable Elo. Two unit tests, Prisma validation and generation, lint and typecheck passed.
- [x] 2. Ranked matchmaking on top of P09 tickets: rating windows that widen over time; fixed competitive configs and approved content versions. - Ranked tickets pin XO and Four in a Row v1, widen on poll, and reserve battle admission. Four unit tests, lint, typecheck and OpenAPI generation passed. HTTP integration requires CI services.
- [x] 3. Rating applied exactly once per result (idempotency key). - The game outbox worker projects each scored result in a serialized ladder transaction. Two unit tests, lint and typecheck passed. Replay acceptance is in private CI.
- [x] 4. Leaderboards in Redis sorted sets, rebuilt from Postgres. - Added revisioned Redis ladders with a PostgreSQL fallback, season reads and live profile privacy checks. Six focused tests, lint, typecheck and OpenAPI generation passed.
- [x] 5. Battle modes: 1v1, 2v2, squad, friendly challenge, daily challenge; `teams`, `team_members`. - Added direct and team challenges, team consent, assigned seats and authoritative side scores. Focused unit test, lint, typecheck, Prisma and OpenAPI generation passed. Pairs HTTP journey is in CI.
- [x] 6. Tournaments: single and double elimination, round robin, groups; registration, seeding, scheduling, forfeits, no-shows, disputes, audited result corrections; `tournaments`, entries, brackets, matches, `competitive_disputes`. - Added four bracket formats, registration, game-runtime results, forfeits and scoped audited review. Five bracket tests, lint, typecheck and OpenAPI generation passed. Included the room-kind migration for the two CI failures and the eight-player live acceptance test.
- [x] 7. Integrity signals: repeated-opponent and collusion flags into `risk_signals` (consumed in P19). - Ranked results emit deduplicated review signals for repeated pairings and one-sided streaks. Focused unit test, Prisma generation, lint and typecheck passed.
- [x] 8. Screens: `/battles`, `/battles/ranked`, `/leaderboards`, `/tournaments`, `/tournaments/[id]`, `/teams`, `/seasons`. - Added all seven localized routes and room standings. Two component tests, lint, typecheck and OpenAPI generation passed. The Arabic mobile flow is registered in the browser suite.

## P15 acceptance

- Private CI on `931ed0c` passed Node 24 lint, typecheck, 229 unit tests, 73 Docker integration tests, nine service health checks, 36 Playwright journeys and all nine app builds. Local lint, typecheck, 227 unit tests and all nine app builds also passed. Two portable media tests ran in CI. [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/50104483688/attempts/2)
- Two finish events for one persisted ranked result changed each player's rating once. Tests also verified wider search on poll, assigned-seat access, team consent and live leaderboard privacy.
- Eight entrants completed single elimination in three rounds. Six results came from the authoritative XO runtime and one match ended in forfeit. An ungranted correction was denied. The authorized correction changed the champion and emitted one audit record on replay.
- The Arabic mobile journey created a team, entered ranked matchmaking from two separate browser sessions, joined the assigned game room, and opened the seasons and leaderboards screens.
- The first integration run exposed the existing room-kind constraint. Later runs exposed fixture deletion order for tournament matches, game actions and browser profiles. The migration and ordered cleanup resolved those failures. Response-aware browser assertions verified cold ranked room navigation. The same head passed on retry after a dependency install delay consumed the initial run's time budget. A second slow browser install on the closeout run left less time than the passing suite needed. The job now allows 45 minutes for cold provisioning and all checks.
- Production Elo calibration and tournament reviewer grant provisioning remain open. Staff risk review belongs to P19. Tournament awards are virtual badge or title metadata. [Rating defaults](decisions/0026-competitive-ratings.md) · [Battle formats](decisions/0027-battle-formats.md) · [Tournament progression](decisions/0028-tournament-progression.md)

## P14 completed steps

- [x] 1. LiveKit integration package with scoped, short-lived tokens, webhook receiver and participant removal. — Added the server SDK for signed grants, webhook verification and revocation. Local token and webhook tests passed. CI verified the signed HTTP receiver and Compose startup.
- [x] 2. Social rooms with members, roles, speaking requests, bans, events, schedules and eligible room types. — Added admissible room types, invitations, registration, discovery, history and reporting. Three focused tests, lint, typecheck, Prisma generation and OpenAPI generation passed. CI covers PostgreSQL idempotency and access checks.
- [x] 3. Host controls including speaker approval, mute, removal, bans, locks, ownership transfer, games and ending rooms. — Added role-checked controls and retried media commands through the outbox. Eight focused tests, lint, typecheck and OpenAPI generation passed. [CI](https://github.com/ahmedbahet/lamma/actions/runs/49076890519) passed live disconnection and old-token replay rejection.
- [x] 4. Room chat, reactions and game invites over Socket.IO. — Validated authenticated socket intents and added encrypted, deduplicated recovery scoped to the current membership. Five focused tests, lint, typecheck, Prisma generation and OpenAPI generation passed. Socket delivery is covered in CI.
- [x] 5. Direct and group call lifecycle with ringing, missed calls, scoped media and block enforcement. — Added the 30-second invitation window, explicit consent and transactional media teardown. Two focused tests, lint, typecheck, Prisma generation and OpenAPI generation passed. Device controls and the two-browser journey are in step 6.
- [x] 6. Localized rooms and calls screens and the Home live-now slot. — Added the browser SDK for explicit device controls, mute state and reconnection. Local UI tests, focused lint and typecheck passed. The first CI browser run exposed missing web proxy routes. Both routes are now present and the journeys assert HTTP responses before navigation.
- [x] 7. Development and production feature flag coverage. — Shared flags gate API, Socket.IO, worker and browser entry points. Calls and voice rooms default on in development. Four focused tests, lint and typecheck passed. Production calls, voice rooms, dating and payments remain off.

## P14 acceptance

- Private CI on `3a7eafd` passed lint, typecheck, 216 unit tests, 70 Docker integration tests, nine service health checks, 35 Playwright journeys and all nine app builds. Local Node 24 lint, typecheck, 214 unit tests and all nine app builds passed. Two unit tests skipped locally ran in CI. [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/49080828751)
- The LiveKit dev server disconnected a banned participant and rejected an unexpired token issued before the ban. The API refused to issue a fresh grant. Tests also verified role limits, exact webhook signature validation and concurrent receipt deduplication.
- Two separate Arabic mobile browser sessions connected after consent, started with their microphones off, synchronized microphone state and ended together when the recipient hung up. Integration tests covered blocks and missed calls. Validation tests covered the eight-participant limit. The Home journey joined a live room as a listener, delivered room chat over Socket.IO and observed the host end the room.
- The first browser run exposed missing Next.js API rewrites. Both targeted journeys and the full suite passed after the routes were added. [First browser run](https://github.com/ahmedbahet/lamma/actions/runs/49079840778)
- Production calls, voice rooms, dating and payments are off. Production LiveKit/TURN hosting and Egyptian telecom review are open. Speed dating requires P18 eligibility and review. [Media access decisions](decisions/0024-livekit-media.md) · [Call lifecycle decisions](decisions/0025-calls.md)

## P13 completed steps

- [x] 1. Stories: `stories` with `published_at`, `expires_at = +24h`, `delete_at = +6 months`; `story_media`, audiences (everyone eligible, friends, close friends, custom, exclusions), views, reactions, polls and votes, `close_friends`. — Prisma validation and generation, UTC retention unit test, focused lint and root typecheck passed. PostgreSQL constraints and concurrent votes are covered by the CI integration test.
- [x] 2. Backend rejects viewer access after `expires_at` regardless of job state; media URLs expire in step. — Three focused unit tests, lint, typecheck and OpenAPI generation passed. CI simulates one second after expiry before any job runs.
- [x] 3. Jobs: `stories.expire`, `stories.purge` (media, thumbnails, views, reactions); owner archive until `delete_at`; early delete. — Archive and immediate early-delete revocation, with BullMQ expiry and storage-first purge. Focused tests, lint, typecheck and OpenAPI generation passed. CI covers archive ownership and storage listing.
- [x] 4. Editor: text canvas, photo/video (30 s, 30 MB), crop and trim, stickers, interactive stickers (poll, question, game invite, room invite, achievement); 20 items per rolling 24 h. — Added the editor, one-use story media, crop and trim, close friends and the rolling cap. Three focused tests, lint, typecheck and OpenAPI generation passed. FFmpeg is covered in CI.
- [x] 5. Viewer: full-screen, progress, pause, swipe, reactions, private replies into chat, report; owner insights. — Viewer, archive, insights, reactions, one vote, reports and private chat replies are wired. Four focused tests, lint, typecheck and OpenAPI generation passed. The Arabic journey runs in CI.
- [x] 6. Home: greeting, story bar, featured content (admin-managed table), continue playing, online friends, live rooms slot (filled in P14), friend activity feed from `activity_events` with cursor pagination, daily challenges slot. — Home uses real stories, curated content, unfinished games, and presence. Public game events project from the outbox. Two focused UI tests, lint, typecheck and OpenAPI generation passed. CI covers feed privacy and cursor behavior.
- [x] 7. Recommendations: transparent weighted scoring from §4.3 with hard privacy filters; chronological feed toggle. — Added weighted ranking after hard privacy filters, snapshot-aware pagination, and a localized chronological toggle. Two focused tests, lint, typecheck and OpenAPI generation passed. CI covers ordering, visibility and preference persistence.

## P13 acceptance

- CI on adef448 passed Node 24 lint, typecheck, 202 unit tests, 62 live integration tests, nine service health checks, 33 Playwright journeys and all nine app builds. Local lint, typecheck, 200 unit tests and all nine builds passed. The two portable media tests ran in CI. [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/49055459737)
- One second after viewer expiry, the API denied story reads, link issuance and use of a previously issued link before the expiry job ran. The owner retained archive access. UTC month-end retention and the 20-item rolling publication cap also passed.
- MinIO listings confirmed removal of quarantine media, thumbnails and all renditions. PostgreSQL confirmed removal of views, reactions and the story. Early deletion revoked access immediately. Purge waited out any outstanding signed upload grant before removing its quarantine object.
- Activity rejected dating and crush types and filtered private rooms even when a row claimed a public event type. Tests also covered profile visibility, two-way blocks, online presence privacy, ranked pagination and saved chronological mode.
- The Arabic mobile journey verified Home navigation, chronological mode after reload, keyboard drawing controls, poll voting, private replies, owner insights, viewer expiry and archive deletion. The first browser run exposed an alert selector and timing failures in the Bluff Master and WebKit voice journeys. The response-aware assertions passed in the full rerun. [First run](https://github.com/ahmedbahet/lamma/actions/runs/49053472749)
- Production story photos and video remain held for malware scanning and content moderation approval. Home includes live-room and daily-challenge slots for their owning phases. [Stories and activity decisions](decisions/0023-stories-and-activity.md)

## P12 completed steps

- [x] 1. Message attachments through the P02 pipeline, including photo and video limits, compression and poster generation. — CI passed live authorization and synthetic FFmpeg checks.
- [x] 2. In-browser voice notes with normalization, waveform, playback speed and a three-minute cap. — Mobile Chromium and WebKit passed recording, upload, signed delivery and 1.5× playback.
- [x] 3. Game invitations, story replies and a virtual gift placeholder. — Stored typed interactions and added authorized room entry without exposing share codes. Local typecheck, focused lint and eight unit tests passed. Story reply and gift creation remain for P13 and P16.
- [x] 4. Eligible forwarding and conversation search scoped to permitted history. — PostgreSQL matches Arabic-normalized authorized batches without a persistent plaintext index. Local typecheck, focused lint and nine unit tests passed.
- [x] 5. Message reporting backed by the reports table. — Added localized reason selection and idempotent reports from viewers with access. Local typecheck, focused lint and nine unit tests passed. Staff review remains in P19.

## P12 acceptance

- Lint, typecheck, unit tests, PostgreSQL and Redis integration tests, health checks, the full Playwright suite and all nine app builds passed. [CI run on 4823948](https://github.com/ahmedbahet/lamma/actions/runs/49033717562)
- Signed attachment delivery denied access to outsiders, blocked peers and former members. Readmission did not grant access to earlier attachments. CI also covered revocable room invitations, Arabic-normalized history search, idempotent forwarding and report deduplication.
- Both Playwright mobile engines recorded a synthetic microphone, uploaded the note, fetched the signed audio and played it at 1.5×. The WebKit fix binds the synthetic device to the chat page and plays the clip after an authenticated fetch.
- Production chat media remains held pending scanning and moderation approval. Story reply creation, gifts and staff report review are scoped to P13, P16 and P19.

## P11 completed steps

- [x] 1. Messaging tables, constraints and migration. — Prisma generation, migration, and PostgreSQL sequence, send-key and same-conversation reply constraints passed.
- [x] 2. Transactional send, idempotency, sequencing and offline notification. — Encryption and tamper tests, focused lint, types and OpenAPI generation passed. HTTP contention and outbox delivery are covered in CI.
- [x] 3. Ordered recovery after the last confirmed sequence. — Cursor validation, focused lint, types and OpenAPI generation passed. CI covers repeated recovery across pages.
- [x] 4. Direct and group conversations, membership and history policy. — Focused contract and permission tests, lint, types and OpenAPI generation passed. CI covers membership change, capacity contention and blocks.
- [x] 5. Limited non-friend message requests. — Request contract tests, focused lint, types and OpenAPI generation passed. CI covers inbox separation, limits, acceptance, decline, block and report.
- [x] 6. Message actions, preferences, typing and privacy-controlled receipts. — Focused tests, lint, types and OpenAPI generation passed. CI covers message actions and private Socket.IO typing delivery. The shared publisher retires queued notifications for deleted accounts so later alerts can proceed.
- [x] 7. Localized inbox, chat, new chat and group creation screens. — Arabic and English UI, optimistic sends, reconnect recovery, request and group controls, and private group photos. Both Arabic mobile messaging journeys passed.

## P11 acceptance

- [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/48997538619) passed Node 24 lint, typecheck, 190 unit tests, 51 PostgreSQL and Redis integration tests, 30 Playwright journeys, health checks and all nine builds. Local lint, typecheck, unit tests and the web build also passed.
- Eight concurrent retries returned one committed acknowledgement and created one encrypted message and one set of delivery events. The notification payload contained no message text.
- Removed group members lost timeline access and issued avatar links. Later messages produced no delivery events for them. Readmitted members could see messages sent since readmission.
- Recovery returned every missed message once and in sequence across pages. The Arabic mobile journey confirmed recovery after reconnecting from offline and verified group removal. A second journey confirmed that requests stayed separate until acceptance.
- Browser reruns confirmed the Arabic navigation label, synthetic-account cleanup and shared login alerts after the publisher began retiring queued events for deleted recipients.
- [Messaging decisions](decisions/0021-messaging.md) cover encryption, group history, request limits and read sharing. Production group photos follow the existing image review hold. Staff review of reported requests remains in P19.

## P10 completed steps

- [x] 1. Friendships: canonical pairs, request lifecycle, account, session and device limits, and resend cooldown. — Concurrent acceptance, expiry, hidden-profile and account-state tests passed in CI.
- [x] 2. Blocking and friends-only access through permissions. — CI covered blocked requests and invites, friends-only gallery access, and signed-link revocation.
- [x] 3. Discovery filters and rule-based suggestions with privacy and block filters before scoring. — Live disclosure, hidden-profile and PostgreSQL-ranked pagination tests passed.
- [x] 4. Communities, memberships, roles, posts, comments, reactions, invites and bans. — CI covered private membership, moderation, polls, media access and cursor pagination.
- [x] 5. Permission-filtered universal search with normalized fields and pg_trgm indexes. — CI covered Arabic and English search, hidden creators and blocked room results. Linked existing localization for bilingual game titles.
- [x] 6. Localized discovery, friends, communities and search screens. — Arabic mobile discovery, friendship, community posting and search passed in the focused and full suites.

## P10 acceptance

- [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/48983568371) passed Node 24 lint, typecheck, 182 unit tests, 44 integration tests, 28 browser journeys and all nine application builds.
- Concurrent accepts produced one canonical friendship. Blocked requests, discovery, game and community invites were denied; the completion head adds reverse-direction discovery and game-invite assertions for final CI.
- The first mobile run exposed missing web API proxy routes. A later full run hit a cold community-route timeout; proxy and navigation wait fixes passed the focused and full journeys.
- Community photos use the existing quarantine and READY pipeline. Production image scanning and moderation remain external blockers. Search covers implemented public users, games, communities and rooms; later domains follow their phases.

## P09 completed steps

- [x] 1. Secret Impostor private roles, clue and discussion rounds, voting and both configurable win rules. — Three seeded tests, targeted lint and root typecheck passed. Arabic mobile journey passed in CI.
- [x] 2. Draw & Guess with batched strokes, rate limits, private words, normalized guesses and drawing reports. — Three seeded tests, targeted lint and root typecheck passed. The throttled ten-player browser journey passed in CI.
- [x] 3. Egyptian Challenge playlist with host-selected games, rounds and difficulty, module transitions and aggregate scores. — Thirteen targeted tests, lint and root typecheck passed. Playlist transitions passed in the Arabic mobile journey.
- [x] 4. Casual Quick Play with durable tickets, Redis queues by region and game, and room fallback. — Two contract tests, targeted lint, Prisma generation and root typecheck passed. Live ticket ownership, regional separation, blocking, retries and expiry passed. Linked the existing ioredis version to the API for cache-backed queues.
- [x] 5. Game Center popular games, recently played and join with code. — OpenAPI contract generation, targeted lint and root typecheck passed. Live catalog privacy and the Arabic invitation-code journey passed.

## P09 acceptance

- CI passed Node 24 lint, typecheck, 174 unit tests, 40 integration tests, service health checks, 27 Playwright journeys and all nine application builds. [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/48950976204)
- Seeded simulations covered minimum and maximum player counts, replay and invalid actions. The server delivered only the player's own Impostor role and score and sent the drawing word only to the current artist. Guesses and drawing reports stayed private.
- Arabic mobile journeys exercised all three games and invitation-code entry. The ten-player drawing test synchronized four strokes under throttling, recorded a report, accepted a correct guess and reached results.
- The first CI run caught non-submitting clue and guess buttons. After fixing them, the second run caught a drawing report that could race a stroke update. Reports and guesses now retry against newer snapshots with the original action ID. [First run](https://github.com/ahmedbahet/lamma/actions/runs/48948048104) [Second run](https://github.com/ahmedbahet/lamma/actions/runs/48949399068)
- Impostor and drawing words are pending-review fixtures. Production playlists require approved component content. Drawing reports persist with the match history, and staff review tooling follows in P19.

## P08 completed steps

- [x] 1. `xo`: 3×3, turn validation, win lines, draws. — Twelve targeted tests, package lint and root typecheck passed; registered and covered by the mobile journey. Timeouts are unscored.
- [x] 2. `four-in-a-row`: 6×7 with gravity, wins in all four directions, draws. — Six focused tests, package lint and root typecheck passed; registered and covered by the mobile journey.
- [x] 3. `memory-match`: server-generated board; unrevealed values never leave the server. — Four seeded tests, package lint and root typecheck passed; registered and covered by the mobile journey.
- [x] 4. `word-challenge`: letter sets, curated Arabic word list behind an interface, normalization policy documented, duplicates rejected, scoring by length and rarity. — Three focused tests, package lint and root typecheck passed. Development fixtures only; production dictionary review remains pending.
- [x] 5. `quick-reflex`: randomized cue, early responses rejected, server-side timing with a latency allowance. — Three focused and seven engine tests, package lint and root typecheck passed. Runtime payload integration and mobile journey passed.
- [x] 6. Register all five; casual and friend-challenge modes. — Catalog, development seeds, localized controls, CI payload tests and five Arabic mobile journeys passed. The full browser suite also had an existing Compatibility summary failure; rerun pending.

## P08 acceptance

- [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/48928519922) passed Node 24 lint, typecheck, 163 unit tests, 38 integration tests, health checks, 23 Playwright journeys and all nine application builds.
- Seeded minimum and maximum player simulations, invalid actions and snapshot replay passed for all five games. Runtime snapshots hid unrevealed memory values and Quick Reflex's future cue and deadline.
- Five Arabic mobile journeys created rooms, played and reached results; Memory Match and Word Challenge used a shortened test timer. An initial Word Challenge form submission failure was fixed. A later unrelated Compatibility summary assertion passed on the full rerun.
- Word Challenge uses a small development fixture dictionary. Human review of a production catalog remains pending, and the fixture refuses production matches. New game definitions default disabled in production.

## P07 completed steps

- [x] 1. `bluff-master`: private bluffs, randomized vote options, duplicate and self-vote rejection, server scoring. — Twenty targeted game/engine tests, lint and typecheck passed. Arabic mobile journey awaits live-service verification.
- [x] 2. `truth-or-dare`: truth, dare or skip with host-selected moderated prompt categories. — Both player-count simulations, lint and typecheck passed. The Arabic mobile test covers private prompts and voluntary skips.
- [x] 3. `would-you-rather`: private votes and aggregate reveal. — Both player-count simulations passed, including private views, duplicate vote rejection, deterministic replay and aggregate-only results.
- [x] 4. `most-likely-to`: group votes, aggregate reveal and nomination opt-out. — The 3- and 15-player simulations, lint and typecheck passed. Silence defaults to no nomination and withdrawal removes existing votes for that seat.
- [x] 5. `compatibility`: two consenting players, independent answers, per-question decline, finished summary and share opt-in. — Five consent, replay, timeout and sharing simulations passed with lint and typecheck. Restricted to private two-account rooms.
- [x] 6. Pending-review prompt seeds and basic profanity/abuse filter hook. — Sixteen original bilingual prompts are seeded for development. Added HTTP/runtime coverage for production approval gating and unit coverage for Arabic and English text filtering.

## P07 acceptance

- Node 24 lint, typecheck, 124 unit tests and all nine application builds passed locally. CI passed 36 integration tests and the health smoke checks. Local PostgreSQL and Redis were unavailable for live integration.
- Seeded matches covered minimum and maximum player counts, replay, invalid actions and personalized views. Bluff submissions stayed private before voting. Vote identities stayed private, and opted-out or departed players never appeared on the ballot.
- The five Arabic mobile journeys passed on the same CI run. The existing notifications journey hit an API connection reset in that run, so a full rerun on the completion commit is required before merge. [Acceptance run](https://github.com/ahmedbahet/lamma/actions/runs/48918691154)
- Compatibility reveals only counts after both players finish. Both must approve copying the summary. Sixteen synthetic prompts remain `pending_review`, and production loads approved prompts only. Full text moderation remains in P19. [Social game decisions](decisions/0011-social-games.md)

## P06 completed steps

- [x] 1. Shared question-game helpers extracted from trivia without changing behavior. — Linked localization for accepted text matching; 12 trivia, helper and Who Knows Me tests, game-module lint and root typecheck passed.
- [x] 2. Egyptian movies: categories, rising difficulty and text-only content. — Pure rules and fictional fixture tests passed (four tests, lint, types); registration, content and browser journey are pending step 7 and acceptance.
- [x] 3. Football quiz: source, review date and current-season flags. — Four fixture tests, lint and types passed; content, registration and browser journey remain for step 7 and acceptance.
- [x] 4. Guess emoji: accepted Arabic and English spellings. — Six fixture tests, lint and types passed; content, registration and browser journey remain for step 7 and acceptance.
- [x] 5. Finish the phrase: Egyptian sayings and spelling variants, no song lyrics. — Six fixture tests, lint and types passed; content, registration and browser journey remain for step 7 and acceptance.
- [x] 6. Riddles: optional hints reduce points; accepted answers. — Seven fixture tests, lint and types passed; content, registration and browser journey remain for step 7 and acceptance.
- [x] 7. Twenty pending-review seeds per game; register all five in registry and game center. — Synthetic pending fixtures, persisted loading, room validation, localized screens and five mobile journeys passed in CI; factual production content remains pending review.

## P06 acceptance

- The full CI run on 2185023 passed lint, typecheck, 90 unit tests, 31 integration tests, 13 Playwright journeys and all nine builds. The five new journeys covered Arabic mobile room creation, play, reconnect and results; the movie journey selected a category and the riddle journey requested a hint.
- Seeded simulations covered minimum and maximum player counts, hidden views, invalid intents and replay. Arabic, English and explicitly listed Franco spelling variants passed focused matching tests.
- The 100 seeded records are synthetic fixtures marked pending review. Factual movie and football catalogs and human review remain outstanding; new game definitions default disabled in production. Phrase fixtures need reviewed English translations before production use.
- The first integration CI run failed because the new test did not load the test environment. The corrected run passed. No production content approval was recorded.

## P05 completed steps

- [x] 1. `egyptian-trivia`: 10 questions, 4 options, 15 s, score `100 + floor(50 × remaining/limit)` for correct answers; accuracy-only mode flag; no repeat questions within a room. — Twelve engine and game tests, lint and types passed, including replay and hidden scores.
- [x] 2. `who-knows-me`: rotating subject, private subject answer, predictions, reveal, skip without penalty. — Two seeded match tests, lint and types passed for private predictions, rotation and skips.
- [x] 3. Question admin API: CSV/JSON import into `question_bank` as `pending_review`; 50 seed trivia questions marked `pending_review`. — Fifty bilingual pending seeds, CSV validation and concurrent MFA-gated imports passed on local PostgreSQL. Lint and types passed after widening seed types.
- [x] 4. Screens: `/games`, `/games/[slug]`, `/games/create`, `/game-room/[id]` (lobby + play), `/results/[id]`, `/games/history`. — Both Arabic mobile matches reached results and history, including forced socket loss and seat, score and deadline recovery. History authorization, view validation, lint and types passed.
- [x] 5. Lean guest route `/join/[token]`: nickname (Arabic, Latin, Franco digits) + warm-up question while waiting; minimal JS bundle. — Guest warm-up persisted in 9.856 s under 4× CPU and slow network throttling. Lobby, invalid invites, mixed nickname, concurrency, lint and types passed.
- [x] 6. Results: rematch, challenge link that creates a new room with attribution to the sharer, server-rendered share card PNG with correct Arabic shaping, Open Graph tags on `/join/[token]`, Web Share API with download + copy fallback. — Linked Sharp for server PNG rendering. Arabic snapshot, attribution, denial, concurrent retries, mobile copy, Open Graph, rematch, lint and types passed.
- [x] 7. Analytics: `invite_opened`, `game_joined`, `warmup_answered`, `game_completed`, `challenge_shared`, `game_room_created`. — Linked shared analytics to API and runtime. All six event names, strict privacy, authorization, idempotent worker redelivery, lint and types passed.

## P05 acceptance

- Full lint, typecheck, 50 unit tests, 25 integration tests and all nine builds passed. The initial build reused three tasks. The final web rebuild reused eight. Local test infrastructure used isolated PostgreSQL, two Redis instances and S3rver on loopback.
- Eight Playwright tests passed in one run with local Edge and the same test servers started separately following memory pressure. Restarted the affected processes and enabled localhost PUT preflight on the disposable bucket. No production configuration changed.
- Guest invite to persisted warm-up took 2.394 s on the final 390×844 run at 4× CPU throttling, 300 ms latency and 90 KB/s download. An earlier cold run took 9.856 s. Excluded invitation paths from Next development logging and verified zero such entries on rerun.
- Both games reached results and history after a forced round-two WebSocket disconnect. Reconnected clients recovered the same seat, score and absolute deadline. Seeded simulations and strict personalized views kept answer keys, predictions and scoring changes private until reveal.
- Inspected the 1200×630 Arabic card and verified it by visual snapshot. Challenge attribution, share fallback, Open Graph and fresh rematch rooms passed. Native OS sharing was not invoked.
- No open P05 acceptance defects. Human review of all 50 pending questions and staff MFA provisioning remain external to this phase. Production seeds leave the games disabled. No staff privileges are seeded.

## P04 completed steps

- [x] 1. `packages/game-engine`: `GameModule` types (§5.7), state machine (§5.6) with cancel and recovery transitions, seeded RNG, injected clock, action pipeline (action ID dedupe, `stateVersion` check, deadline check). — Seven engine tests, lint and types passed, including duplicate, stale, late, turn, payload and membership rejection.
- [x] 2. Tables: `game_definitions`, `game_versions`, `game_configs`, `game_rooms`, `game_room_members`, `game_invites`, `game_matches`, `game_rounds`, `game_actions`, `game_snapshots`, `game_results`, `question_bank`, `question_translations`, `question_reviews`. — Corrected a match table name during fresh migration testing. PostgreSQL host, action version and review constraints, lint and types passed.
- [x] 3. `game-runtime`: one authoritative owner per match (Redis lock with lease and handover), timer scheduling, action log + periodic snapshots, recovery after process restart. — Linked ioredis, database, registry and engine for leased scheduling and replay. Fixed fixture cleanup order. Lease loss, handover, timer, log replay, lint and types passed.
- [x] 4. Rooms and lobby: create, join, leave, ready, start, kick, host transfer on disconnect, room types from §5.4 (casual private and public now; others as types only). Invite codes: unguessable, revocable, rate-limited. — Linked the registry and shared room operations to API and realtime. HTTP capacity, revocation, block, kick, handover, concurrent start, lint and types passed.
- [x] 5. Guests: guest identity row with nullable `user_id` (claimable on registration), allowed only in private casual rooms. — Aligned expiry with the auth clock and UTC fixtures. Private-only joins, concurrent registration claim delivery, session rotation, auth regression, lint and types passed.
- [x] 6. Socket protocol for `game.*` events; reconnect with last `stateVersion` returns a personalized snapshot. — Linked runtime, permissions and validation for authenticated commands and per-player views. Fixed a forbidden code field in room broadcasts. Socket isolation, duplicate submission, personalized replay, lint and types passed.
- [x] 7. Results persisted exactly once (idempotency key per match) and exposed via `/matches/{id}/results`. — Eight simultaneous finishes produced one result and one notification event. HTTP member, outsider and block checks, lint and types passed.
- [x] 8. A tiny `test-counter` game module used only by engine tests. — Added test-only Zod for strict counter intents. Two and four player runs, hidden views, real process kill, version 5 plus action replay, lint and types passed. Skipped unsupported versions before lease acquisition.

## P04 acceptance

- Full lint, typecheck, 41 unit tests, 24 integration tests and nine uncached builds passed. The compiled API, realtime service, game runtime and worker returned healthy responses on loopback. Local fixtures used UTC PostgreSQL 17, two Redis instances and S3rver.
- Killed the runtime in ROUND_ACTIVE at version 6, after a version 5 snapshot and one further action. The new process took over the expired lease, recovered version 6 and reached the same version 10 snapshot as uninterrupted play, including the RNG cursor and deadline.
- Duplicate, stale, late, unauthorized, wrong-phase, wrong-turn and malformed actions were rejected. Socket tests verified personalized reconnect, outsider denial and one log entry for repeated submissions.
- Eight concurrent finish attempts yielded one result row and one game.finished outbox event. Participant reads passed. Outsiders and blocked players were denied.
- Corrected the migration name mismatch, fixture cleanup order, guest expiry clock and an optional invitation field in socket delivery during verification. No open P04 acceptance defects.
- [Game runtime decisions](decisions/0007-game-runtime.md) document timing and access defaults. The counter is registered only by tests. P04 has no playable public title or browser journey. Human review of game content and all production restrictions remain unchanged.

## P03 completed steps

- [x] 1. `realtime`: Socket.IO with Redis adapter, session-cookie auth on connect, a private room per user, server-side authorization for every room join, disconnect within seconds of session revocation. — Socket.IO, Redis adapter, ioredis and test client link authenticated devices. Forged cookie, origin, guessed room, logout under five seconds, lint and types passed.
- [x] 2. Delivery: outbox → publisher → real-time fan-out. Durable per-user event stream with sequence numbers and a `sync since <sequence>` endpoint for missed events. — Linked cache Redis and shared event schemas. Concurrent redelivery, live drop, replay, isolation, validation, lint and types passed.
- [x] 3. Presence: Redis keys with TTL heartbeat; `presence.changed` filtered by privacy settings and blocks. — Redis leases expire after 30 seconds. Multiple tabs, private defaults, two-way blocks, lint and types passed.
- [x] 4. Notifications: `notifications`, `notification_preferences`, `notification_deliveries`, `push_subscriptions`. Categories from §14.1; in-app + socket delivery; web push (VAPID) job; email through a provider interface (mailpit locally); quiet hours, dedupe, expiry; no sensitive previews by default. — Added web-push and types for VAPID. Inbox, settings, quiet hours, suppression, retry-safe jobs, socket outbox, lint and types passed using test transports.
- [x] 5. Web: real-time provider, `useSocketEvent`, reconnect with resync, `/notifications` center, header badge, push opt-in flow. — Linked Socket.IO client for live replay. Mobile Edge verified Arabic and English, offline resync, badge, settings, read, clear and denial. Fixed worker ESM import. Subscription ownership, opt-out, lint and types passed.
- [x] 6. [stretch] k6 smoke script: 2,000 concurrent sockets locally. — Verified Grafana k6 v2.4.0 reached 2,000 simultaneous authenticated loopback sockets on one synthetic account. Lint and types passed.

## P03 acceptance

- Full lint, typecheck, 32 unit tests, 17 integration tests, nine uncached application builds and five Playwright journeys in Edge passed. Local fixtures used loopback PostgreSQL 17, two Redis instances and S3rver.
- A real socket received sequences 1 and 4 around a disconnect. Sync recovered 2 and 3 once. Concurrent redelivery, overlapping pages, duplicate live messages and cross-account denial passed.
- HTTP logout disconnected the authenticated socket in under five seconds. Forged sessions, foreign origins and guessed room names were denied. Multi-tab presence respected private defaults and blocks in both directions.
- Disabled categories, mutes, expired requests, overnight UTC quiet hours and mandatory security alerts passed. The mobile journey verified reconnect, unread count, read, clear, persisted settings, English and signed-out denial.
- The worker sent one synthetic email to local Mailpit v1.27. Push opt-in, ownership and opt-out used synthetic API inputs. BullMQ ran against test transports. No real push service was contacted.
- The browser run exposed a worker import error, fixed and verified through the real entry point. A delivery test initially shared a database with the browser worker. It passed in isolation and in the full integration suite.
- [Realtime](decisions/0005-realtime.md) and [delivery](decisions/0006-notification-delivery.md) record defaults. No open P03 acceptance defects. Production email and web push configuration remain external. Existing production media restrictions and disabled features are unchanged.

## P02 completed steps

- [x] 1. `packages/permissions`: policy engine (subject, action, resource), staff and community roles, feature-specific account restrictions, block and mute checks. Tables `user_blocks`, `user_mutes`. — Policy tests, PostgreSQL self-edge and concurrent duplicate denials, lint and types passed.
- [x] 2. Profiles: full `user_profiles`, `user_privacy_settings`, `profile_preferences`, `user_statistics`. `GET/PATCH /profiles/me`, `GET /profiles/{username}` with field-level visibility. — Generated OpenAPI and passed UTC age, strict input, HTTP visibility, two-way block equivalence, lint and types.
- [x] 3. Media: `media_assets` with the §24.1 state machine, `POST /media/uploads` (presigned, quarantine bucket, size limits), `POST /media/uploads/{id}/complete`, content sniffing by file bytes. — Added aws4fetch for S3 signing. Byte limits, idempotency, foreign ownership, signed PUT and completion passed locally with S3rver, lint and types passed.
- [x] 4. `media-worker`: validate, strip EXIF, Sharp variants (512px profile, 1600px long edge, WebP thumbnail), HEIC when supported, status updates; abandoned-upload cleanup job (24 h). — Linked database, BullMQ and Sharp for durable jobs and bounded image decoding. GPS and EXIF removal, dimensions, Redis processing, cleanup, lint and types passed. Production holds images for safety review.
- [x] 5. Media authorization service and signed delivery URLs whose expiry follows access rules. — Viewer, object, variant, expiry, deletion, private HTTP denial, lint and types passed. Grants last at most two minutes.
- [x] 6. Gallery: 10 numbered slots reserved in a transaction, one primary profile photo (partial unique index), upload, replace, reorder, delete, per-photo visibility. — Eleven parallel uploads yielded ten slots and one conflict. Separate primary, reorder, edit, replace, block, link revocation, delete, lint and types passed.
- [x] 7. Screens: `/u/[username]`, `/profile/me`, `/profile/edit`, `/profile/gallery` (crop, rotate, progress, retry, drag to reorder). — Four screens, loading states, typed client, lint and types passed. Arabic mobile Edge verified editing, crop dimensions, rotation, upload, delivery, deletion, offline and denial.

## P02 acceptance

- Full lint, typecheck, 28 unit tests, 13 integration tests, nine uncached builds and four Edge journeys passed. Local tests used isolated loopback PostgreSQL 17, Redis and S3rver. CI uses Docker Compose and MinIO.
- Eleven signed uploads completed in parallel. Ten concurrent gallery additions succeeded and the eleventh returned a conflict. A separate primary photo fit alongside the ten slots.
- HTTP reads denied private and deleted photos, cross-user link reuse, expired signatures and links revoked by privacy changes, blocks or replacement. Blocked profiles matched missing profiles in both directions.
- All three WebP variants stripped EXIF from a GPS-tagged JPEG. The Arabic mobile journey verified the dimensions after rotating and cropping a rectangular image.
- The first full browser run encountered a recovery bootstrap error and a slow cold route compilation. The tests now exercise the retry control when needed and wait for navigation. All four passed together on rerun.
- [Visibility](decisions/0003-profile-visibility.md) and [media safety](decisions/0004-media-safety.md) document defaults and constraints. Friends-only access stays owner-only pending P10. HEIC depends on host codec support and was not tested locally.
- No open P02 acceptance defects. Production images are held for review until malware scanning and content moderation are approved and integrated.

## P01 completed steps

- [x] 1. Models: `users`, `auth_identities`, `password_credentials`, `verification_challenges`, `sessions`, `passkeys` (table only), `consent_records`, `security_events`, `webhook_receipts`, and the registration fields of `user_profiles` (username, display_name, private_name, birth_date). — Prisma generation, fresh PostgreSQL migration, concurrent identity and receipt test, lint and types passed.
- [x] 2. `VerificationProvider` interface in `auth-gateway` with: `MockProvider` (dev/test only, refuses to boot in production), `WhatsAppCloudAdapter` (signed webhook check, message parsing, dedupe by provider message ID), `SmsProvider` interface with a stub. — Added Zod for gateway input validation. Signed synthetic webhook, tampering, recipient, duplicate, production mock and SMS refusal tests, lint and types passed.
- [x] 3. Challenge service: 128-bit URL-safe code, stored hashed, 5-minute TTL, purpose-bound (register, login, recovery, phone change), one active per session and purpose, atomic single use, sender must equal the E.164 phone given at start, generic responses that don't reveal whether a phone exists. — Connected workspace database, permissions and gateway packages. PostgreSQL expiry, sender, purpose, replacement, cross-session, concurrent consumption and replay tests, lint and types passed.
- [x] 4. Endpoints: `/auth/verification/start|status|complete`, `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/sessions` (list, revoke), `/auth/recovery/start|complete`. Real-time `auth.verification.updated` with polling fallback. — Connected the event contract package for live SSE and polling. HTTP registration, signed-in devices, revocation, generic login failures, lint and types passed.
- [x] 5. Sessions: HttpOnly secure cookie, rotation on login and privilege change, revocation, logout from all devices, CSRF protection. Account state machine from §3.5 with feature-specific restrictions. — Added device-bound recovery and privilege rotation. Lifecycle, feature restrictions, CSRF, stale cookies, foreign-session denial, logout-all, lint and types passed.
- [x] 6. Passwords: Argon2id, minimum 15 characters, paste allowed, compromised-password check behind an interface (k-anonymity range API with an offline fallback list). — Used Node Argon2id and optional padded prefix lookup with offline fallback. Length, paste, hashing, mocked range, lint and types passed.
- [x] 7. Usernames: 3–24 characters, normalized uniqueness, confusable-character check, reserved names, change cooldown. — Added Arabic and Latin username validation, reserved names and a 30-day cooldown. Confusable, concurrency, lint and type checks passed.
- [x] 8. Rate limits from §25.2, `security_events`, and a new-login alert written to the outbox. — Concurrent device, phone, session and polling limits, generic failures, transactional alerts, lint and types passed.
- [x] 9. Screens: `/welcome`, `/login`, `/auth/verify` (prefilled wa.me link, live status, anti-forwarding warning), `/register`, `/forgot-password`, `/reset-password`, `/onboarding` (skippable), `/settings/sessions`. — Added React Query for server state, React Hook Form for forms and Zustand for in-memory challenges. Eight loading states, two mobile Edge journeys, lint and types passed.
- [x] 10. [stretch] Passkey registration and login (WebAuthn) after first sign-in. — Added SimpleWebAuthn server and browser libraries for origin, signature and user verification. Virtual Edge enrollment and login, replay contention, anonymous denial, lint and types passed.

## P01 acceptance

- Passed local lint, typecheck, 21 unit tests, 7 PostgreSQL/Redis integration tests, all 9 app builds and 3 Playwright journeys in Edge. Isolated loopback PostgreSQL and Redis replaced Docker locally.
- The 390×844 Arabic journey entered from home, verified a mock message, registered, confirmed email separately, signed out, logged in by password and revoked another browser. Recovery and virtual WebAuthn enrollment and sign-in also passed. English, offline, retry and missing-proof states passed.
- PostgreSQL rejected expired, replayed, wrong-purpose, wrong-sender and cross-session challenges. Concurrent consumption, rate limits and generic login failures passed. The signed synthetic WhatsApp fixture rejected tampering and duplicate delivery. Production refused the mock.
- No open P01 acceptance defects. See [authentication decisions](decisions/0002-authentication.md) for recognized-device recovery, session expiry, the 30-day username cooldown and the browser event stream.
- Production WhatsApp, SMS, email delivery and legal copy remain pending. Development uses mock messages and test-only legal notices. The password range lookup is opt-in and tests used an offline list and mocked transport. New login alerts are queued for later notification delivery.

## P00 completed steps

- [x] 1. Split `docs/PRODUCT_SPEC.md` into `docs/spec/NN-<slug>.md`, one file per top-level numbered section (01–42), content unchanged. Write `docs/spec/INDEX.md` (one line per file). — Reassembled all 42 indexed sections byte-for-byte, including the preamble in 01.
- [x] 2. Monorepo: pnpm workspace, `turbo.json`, strict base `tsconfig`, ESLint + Prettier, `.nvmrc`, root scripts matching the AGENTS.md commands. — Added pnpm/Turbo orchestration, TypeScript, ESLint, Prettier, tsx, Vitest and Playwright for builds and verification. Command test, lint and types passed.
- [x] 3. App skeletons with a `/health` endpoint and Zod-validated env config that fails fast: `web`, `admin` (Next.js), `api`, `realtime`, `game-runtime`, `worker`, `media-worker`, `scheduler`, `auth-gateway`. — Next/React serve web and admin, Nest serves the API and Zod validates process settings. All nine dev health checks, config test, lint and types passed.
- [x] 4. Package skeletons: `database` (Prisma, schema folder, models `outbox_events`, `audit_logs`, `feature_flags`), `validation`, `event-contracts` (`EventEnvelope`), `config` (feature flags with production defaults per AGENTS.md), `permissions` (interfaces only), `localization` (ar-EG/en loader + Arabic normalizer with tests), `design-tokens` (spec §2 palette, spacing, radii, type scale), `ui` (shadcn init: Button, Input, Card, Sheet, Dialog, Toast, Skeleton, EmptyState, ErrorState, OfflineBanner), `api-client` (OpenAPI generation script), `analytics` (`track()` + event names), `observability` (logger with redaction). — Prisma and its PostgreSQL adapter provide durable storage, Radix supplies accessible dialogs. Generated Prisma and OpenAPI, six contract/UI tests, lint and types passed.
- [x] 5. `compose.yaml`: postgres, redis-cache, redis-queue, minio + bucket init, mailpit, livekit (dev). `.env.example` from spec §27.3. — Added loopback-only services and generated local credentials. Port test, lint and types passed. Compose startup passed in CI.
- [x] 6. Outbox publisher in `worker` + BullMQ setup + one example job with idempotency and retry tests. — BullMQ runs bounded retries with durable event IDs and atomic receipts. Prisma generation, retry unit test, lint and types passed. Live concurrency and retry passed in CI.
- [x] 7. Web app shell: locale switch with RTL/LTR, dark/light/system theme, fonts, persistent header and five-tab bottom nav (Home, Games, Discover, Dating, Chats) with placeholder pages, desktop sidebar, PWA manifest and a service worker that never caches authenticated responses. — Tailwind, Lucide and bundled Cairo/Inter fonts support the responsive shell. UI tests, lint, types and the Edge journey passed, including RTL, themes and offline state.
- [x] 8. CI workflow: lint, typecheck, unit, integration (compose services), build. — Restricted CI to PRs and main pushes. Trigger and required-command test, lint and types passed. Clean PR verification passed.
- [x] 9. Docs: `docs/ARCHITECTURE.md` (one page), `docs/decisions/0001-stack.md`, fill the phase table in `docs/STATUS.md`. — Documented startup, process boundaries, storage, retry semantics and stack choices. Verified all 23 phase rows and startup instructions.

## P00 acceptance

- [Clean GitHub Actions run](https://github.com/ahmedbahet/lamma/actions/runs/48692004822) passed on f240901 in the private ahmedbahet/lamma repository. It installed with the frozen lockfile, generated Prisma, ran lint, typecheck and unit tests, and built all nine apps.
- Compose started the development services and initialized the bucket. Migration and seed passed. The pnpm dev smoke test confirmed HTTP 200 and the expected identity from all nine health endpoints.
- The PostgreSQL and Redis integration test recovered a lost acknowledgement, exercised concurrent redelivery and verified one durable receipt.
- Playwright passed in CI Chromium and local Edge. Arabic RTL, English LTR, light, dark, system preference, offline feedback, mobile tabs and the desktop sidebar were verified.
- Local Windows lint, typecheck, unit tests and all nine builds passed. Docker was unavailable locally and PostgreSQL was unreachable there. CI verified the live services.
- The earlier repository's Actions billing failure was confined to that destination. The former repository and its PR remain untouched. No open P00 defects.

## Backlog

- P12 stretch. Add a GIF picker through a licensed provider once one is approved.

## Known defects

- P22. Wallet balances emitted a hydration warning in the passing development-server run. Confirm initial client and server markup agree on the release candidate.

- P13 production story uploads remain held pending approval and integration of malware scanning and content moderation.

- P12 production chat media remains held pending approval and integration of malware scanning and content moderation.

- P11 production messaging requires a managed encryption key. Group photos are held until production image scanning and moderation are approved.

- P10 community images remain held for review in production until malware scanning and image moderation are approved and integrated.

- P09 Secret Impostor, Draw & Guess and The Egyptian Challenge require approved production content. Draw & Guess staff report review remains in P19.

- P08 Word Challenge needs a reviewed production Arabic dictionary; the development fixture is blocked in production.

- P06 production content is not ready: the movie and football catalogs use synthetic fixtures, and phrase fixtures lack reviewed English translations. New game definitions default disabled in production pending content review.

## Spec conflicts

## External approvals and blockers

- P19 production erasure stays off pending owner approval of legal and retention policies, shared content and evidence handling, financial disposition and backup recovery. Restore verification covered isolated, same-lineage public snapshots with a separate protected register. Linkable billing references remain personal data.
- P19 staff MFA grants and support assignments require operational provisioning. Production contact changes and legal copy await approval. Moderation hints remain mock-only and advisory. The production gates on dating, payments, calls and voice rooms remain unchanged.

| Item | Owner | Status |
|---|---|---|
| WhatsApp Cloud API number and use-case approval | Ahmed | open |
| SMS verification provider (fallback) | Ahmed | open |
| Production email provider and reviewed Terms and Privacy copy | Ahmed | open |
| Production VAPID keys and contact | Ahmed | open, web push unavailable until configured |
| Paymob merchant approval | Ahmed | open |
| Egyptian legal review (data protection, telecom, dating) | Ahmed | open |
| Age-assurance vendor | Ahmed | open |
| Production hosting, storage, LiveKit/TURN | Ahmed | open |
| Human review of game content | Ahmed | open |
| Production malware scanning and content moderation | Ahmed | open, images, chat media and story media held for review |
| Production messaging encryption key | Ahmed | open, required for sending and opening message text |
| Moderation and support staffing | Ahmed | open |

Production flags `dating`, `payments`, `calls`, `voice_rooms` stay OFF until their matching rows are closed.
