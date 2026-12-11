# LAMMA — Full Production Project Specification

**Project:** LAMMA | لَمّة  
**Product category:** Social networking, multiplayer gaming, dating and digital entertainment  
**Primary market:** Egypt  
**Expansion market:** Middle East and North Africa  
**Platform:** Responsive web application and installable Progressive Web App (PWA)  
**Languages:** Egyptian Arabic and English  
**Product scope:** Complete production version

> العب، اتعرف، اتحدى، واتجمع.

This specification defines the complete Lamma platform, without limiting it to an MVP or pilot. All major features are included in the production scope.

It covers product functionality, screen layouts, user journeys, business rules, database architecture, backend services, APIs, real-time communication, game mechanics, security, administration, monetization, infrastructure, deployment and operational requirements.

The intention is for this to become the master reference for developing Lamma through Codex, other AI coding agents and human developers.

## 1. Product vision

Lamma is a digital social destination where users can:

- Meet new people and make friends.
- Play real-time multiplayer games.
- Participate in private and public gatherings.
- Chat through text, photos, voice notes and calls.
- Discover romantic matches and secret crushes.
- Publish stories and share experiences.
- Participate in battles, tournaments and championships.
- Build a recognizable social identity.
- Earn rewards, customize profiles and purchase virtual items.
- Create and participate in communities.

Unlike platforms that focus exclusively on dating, gaming or messaging, Lamma combines these experiences into one interconnected ecosystem.

All entertainment sections share the same accounts, friendships, permissions and progression systems.

### 1.1 Product structure

The full platform contains 15 major modules, with communities, calls, search and events implemented as integrated subsystems.

| # | Module | Arabic name |
| --- | --- | --- |
| 01 | Authentication | تسجيل الدخول |
| 02 | Home | الرئيسية |
| 03 | Games | الألعاب |
| 04 | Chats & calls | المحادثات |
| 05 | Dating & crushes | التعارف |
| 06 | Discover & communities | اكتشف |
| 07 | User profiles | البروفايل |
| 08 | Stories | الحالات |
| 09 | Social rooms | اللمات |
| 10 | Battles & tournaments | التحديات |
| 11 | Store & rewards | المتجر والمكافآت |
| 12 | Notifications | الإشعارات |
| 13 | Settings & support | الإعدادات |
| 14 | Administration | لوحة التحكم |
| 15 | Trust & safety | الأمان والإشراف |

### 1.2 Production account types

| Account type | Permissions |
| --- | --- |
| Visitor | Public landing pages and permitted game invitations |
| Guest player | Temporary participation in eligible private casual games |
| Registered user | Standard social and gaming functionality |
| Premium user | Standard functionality plus purchased premium benefits |
| Community manager | Manage an authorized community |
| Room host | Manage an authorized live room |
| Moderator | Assigned content and safety responsibilities |
| Support agent | Restricted customer support tools |
| Administrator | Authorized platform management |
| Platform owner | Restricted high-level operational controls |

I recommend an 18+ platform-wide age requirement for the full production release because Lamma combines dating, private messaging, stranger discovery and live voice communication. This is a proposed product decision, not a previously established requirement. Supporting minors would require a substantially different safety architecture.

## 2. Brand identity and global UX

### 2.1 Visual direction

Lamma should have a recognizable, premium, playful identity that is distinctly Egyptian without relying on stereotypical imagery.

### لَــمّــة

### LAMMA

> مش مجرد لعبة.. دي لمة.

| Token | Color |
| --- | --- |
| Background | `#100D16` |
| Surface | `#211B2E` |
| Primary | `#8B5CF6` |
| Dating | `#EC4899` |
| Rooms | `#22D3EE` |
| Rewards | `#FBBF24` |
| Success | `#22C55E` |
| Danger | `#EF4444` |

Primary calls to action include **يلا نلعب** and **اكتشف ناس جديدة**.

This is the proposed production design system.

### 2.2 Design system specifications

| Property | Specification |
| --- | --- |
| Default theme | Dark |
| Additional themes | Light and system preference |
| Arabic typography | Cairo or Tajawal |
| English typography | Inter |
| Base spacing | 4px grid |
| Card radius | 12–20px |
| Buttons | Minimum 44px touch height |
| Icons | Consistent Lucide-based icon system |
| Body text | Approximately 14–16px |
| Section headings | Approximately 20–24px |
| Navigation | Persistent app shell |
| Animation | 150–300ms for normal transitions |
| Accessibility | WCAG 2.2 AA target |
| Arabic direction | RTL throughout the interface |
| Reduced motion | Respect operating system preference |
| Haptic feedback | Where supported by device/browser |
| Data saver | Reduce autoplay, media quality and downloads |

The interface must correctly handle Arabic, English, Franco-Arabic, emojis and mixed-direction conversations.

### 2.3 Navigation

The mobile app shell provides persistent bottom navigation for Home, Games, Discover, Dating and Chats. Home presents stories, friends, activity and featured events, with quick access to online friends, live rooms and daily challenges.

On desktop, the same navigation becomes a left or right sidebar depending on the selected language. A secondary sidebar can show online friends, active rooms or conversation information.

Profile, notifications, universal search and the wallet remain accessible through the header.

### 2.4 Universal UX requirements

Every screen must include appropriate loading, empty, error, permission-denied, offline and success states. Every destructive action requires suitable confirmation, and every failed network action offers retry or recovery where possible.

The application must preserve drafts, scroll position, unfinished messages and active game state when users navigate away or temporarily lose their internet connection.

Sensitive content must not be cached by the PWA service worker in a way that exposes it after logout.

## 3. Authentication and account management

Authentication is the foundation of Lamma. Every registered user must have a unique, verified identity.

### 3.1 Authentication methods

The original authentication requirements remain:

| Method | New users | Existing users |
| --- | --- | --- |
| WhatsApp verification | Yes | Yes |
| Phone + password | No | Yes |
| Email + password | No | No |
| Passkey security enhancement | After registration | Optional |
| WhatsApp password recovery | — | Yes, subject to provider availability |

#### Important production issue: WhatsApp policy

There is a potential blocker that must be addressed before committing to WhatsApp-only registration.

WhatsApp's Business Messaging Policy, updated on September 23, 2026, explicitly lists dating services among restricted services. Because Lamma includes dating, we cannot assume Meta will approve the proposed authentication integration, even if WhatsApp is only used for verification.

Authentication should therefore use an interchangeable verification-provider architecture:

- WhatsApp verification, if Meta approves Lamma's use case.
- SMS verification as an emergency alternative, subject to owner approval.
- Phone/password authentication for registered users.
- Optional passkeys and recovery methods.

Using unofficial WhatsApp automation on a laptop does not resolve the policy issue. The full production version must use an authorized integration.

### 3.2 Welcome and login screen

The welcome screen presents the Lamma identity, the message **أهلاً بيك في اللمة** and the subheading **العب واتعرف على ناس جديدة**. Its primary action is **Continue with WhatsApp**. Existing users can instead enter an Egyptian `+20` phone number and password, log in, or start password recovery. The screen links to the Terms and Privacy Policy.

### 3.3 WhatsApp verification process

```text
User enters their phone number
              ↓
Backend generates a secure random code
              ↓
User opens WhatsApp using a prefilled message
              ↓
User sends message to Lamma's official number
              ↓
Authorized gateway receives verification message
              ↓
Backend validates sender, code and session
              ↓
Browser receives verification status
       ┌──────┴──────┐
New account      Existing account
Registration     Authenticated
form             homepage
```

The backend creates a cryptographically random 128-bit challenge, represented as a URL-safe code. A shorter display reference can accompany it.

Example WhatsApp message:

```text
LAMMA LOGIN

Verification: LM-k7dV8qzE3sN5u2pR4xYhAw

I requested this login myself.
```

Opening WhatsApp does not automatically send the message. The user must confirm sending it.

The server verifies the sender against the phone number supplied when the challenge was created, confirms the intended action, and binds the request to the original browser session.

Meta provides the Cloud API and signed webhook mechanism required to implement the authorized version of this integration.

#### Verification rules

| Property | Proposed configuration |
| --- | --- |
| Challenge lifetime | 5 minutes |
| Challenge use | One successful consumption |
| Phone format | International E.164 |
| Active challenge | One per browser session and purpose |
| Challenge storage | Hash, not plaintext |
| Verification | Trusted provider sender identifier |
| Browser status | Real-time event with polling fallback |
| Replay protection | Atomic challenge consumption |
| Duplicate messages | Deduplicated by provider message ID |
| New login alert | Enabled |
| Failed attempts | Adaptive rate limiting |
| Phone enumeration | Generic responses |

New registrations, logins, password recovery and phone changes use separate challenge purposes. A challenge generated for one purpose cannot authorize another.

### 3.4 Registration form

After phone verification, new users complete their account.

| Field | Requirement |
| --- | --- |
| Full name | Required, private by default |
| Display name | Required, publicly visible |
| Username | Required, unique |
| Phone number | Verified, locked during registration |
| Date of birth | Required |
| Email | Required, separately verified |
| Password | Required |
| Confirm password | Required |
| Gender | Optional unless needed for an opted-in feature |
| Governorate/city | Optional |
| Interests | Optional |
| Terms acceptance | Required |
| Privacy acknowledgment | Required |
| Marketing consent | Separate and optional |

The profile wizard then offers profile photo upload, interest selection, friend invitations and a first game.

Users can skip optional onboarding without losing their account.

#### Username rules

Usernames contain 3–24 supported characters. The system normalizes usernames for uniqueness, prevents misleading Unicode impersonation, reserves official names and limits frequent username changes.

Display names support Egyptian Arabic, English and Franco-Arabic.

#### Password rules

Passwords should support long passphrases, password managers and paste functionality. Use a proposed minimum of 15 characters for password-only authentication, reject known compromised passwords, and hash passwords with Argon2id.

Do not store plaintext passwords, require arbitrary periodic password changes or expose password hashes to any administrative interface.

### 3.5 Account lifecycle

```text
UNVERIFIED
    ↓
PHONE_VERIFIED
    ↓
REGISTRATION_PENDING
    ↓
ACTIVE
    ├── RESTRICTED
    ├── SUSPENDED
    ├── DEACTIVATED
    └── DELETION_PENDING
              ↓
           DELETED
```

Account restrictions can be feature-specific. For example, a user may be temporarily prohibited from messaging while remaining able to access permitted games.

Security and safety restrictions cannot be bypassed by purchasing premium membership.

### 3.6 Sessions and recovery

Production authentication includes secure HTTP-only cookies, CSRF protection, session rotation, session revocation, active-device management, logout from all devices and reauthentication before sensitive changes.

A phone-number change requires verification of the new number and strong authorization of the existing account. Possession of a newly reassigned phone number must not automatically grant access to the previous owner's account.

If WhatsApp becomes unavailable, existing users retain phone/password access. Recovery through verified email, passkeys or an appropriately controlled support process prevents permanent account lockouts.

### 3.7 Authentication implementation

Frontend routes: `/welcome`, `/login`, `/register`, `/auth/verify`, `/forgot-password`, `/reset-password`, `/onboarding`.

Backend modules: `AuthService`, `VerificationProvider`, `WhatsAppAdapter`, `SessionService`, `RegistrationService`, `PasswordService`, `RecoveryService`, `RiskService`.

Database: `users`, `auth_identities`, `password_credentials`, `verification_challenges`, `sessions`, `passkeys`, `consent_records`, `security_events`, `webhook_receipts`.

## 4. Home section — الرئيسية

Home is the personalized dashboard of the entire Lamma ecosystem. A typical homepage includes a localized greeting, the user's story, friend stories, a featured challenge such as **تحدي الأفلام المصرية**, shortcuts to rooms, battles and rewards, a live-room preview and friend activity with contextual actions.

All sample names and activities in product mockups are illustrative and fictional.

### 4.1 Homepage components

| Component | Functionality |
| --- | --- |
| Personal greeting | Display name, localized greeting |
| Story carousel | Active, permitted stories |
| Featured event | Admin-selected campaigns |
| Continue playing | Return to unfinished games |
| Quick play | Start suitable matchmaking |
| Online friends | Available friends, according to privacy settings |
| Live rooms | Rooms eligible for the current user |
| Friend activity | Games, achievements and shared content |
| Suggested people | Relevant friendship recommendations |
| Communities | Joined and recommended communities |
| Daily challenges | Available competitive activities |
| Missions | Optional progression objectives |
| Upcoming events | Scheduled tournaments and gatherings |

### 4.2 Activity feed

Feed items are structured events, not arbitrary text posts.

Examples include completing a game, winning a tournament, creating a public room, joining a community, earning a badge or voluntarily sharing an achievement.

Users can react, comment on supported public activities, mute an account, hide an item, report content or initiate a game challenge directly.

Sensitive events such as dating likes, crushes, private messages, account changes and private room participation must never enter the general feed.

### 4.3 Recommendation system

Start production recommendations with a transparent scoring model.

| Signal | Example weight |
| --- | --- |
| Friendship and mutual connections | 30% |
| Shared interests | 25% |
| Previous gaming activity | 20% |
| Recent eligible activity | 15% |
| Language and regional relevance | 10% |

These are configurable initial weights rather than a validated ranking algorithm.

Safety and privacy eligibility are hard filters applied before scoring. Users can switch to a chronological feed or reduce personalized recommendations.

Frontend: `/home`, `/activity`, `/events`, `/search`.

Backend: `FeedService`, `RecommendationService`, `ActivityService`, `EventService`, `FeaturedContentService`.

Database: `activity_events`, `activity_reactions`, `activity_comments`, `feed_preferences`, `featured_content`, `events`, `event_participants`.

## 5. Games section — الألعاب

Games should be independently entertaining while also acting as a bridge between the social, dating and competitive sections.

### 5.1 Game center

The Game Center highlights Quick Play, Find Players, Create Room, Join with Code, Ranked Battles and Play with Friends. The game library presents featured entries such as Egyptian Trivia, Who Knows Me?, Bluff Master, Football Quiz, Secret Impostor and Word Challenge.

### 5.2 Complete game library

The proposed production catalog includes 20 games.

| # | Game | Players | Typical duration |
| --- | --- | --- | --- |
| 1 | Egyptian Trivia | 2–8 | 5–10 min |
| 2 | Who Knows Me Best? | 2–10 | 5–15 min |
| 3 | Egyptian Movies | 2–8 | 5–10 min |
| 4 | Football Quiz | 2–8 | 5–10 min |
| 5 | Bluff Master | 3–10 | 10–15 min |
| 6 | Truth or Dare | 2–10 | Flexible |
| 7 | Would You Rather | 2–20 | 5–10 min |
| 8 | Most Likely To | 3–15 | 5–10 min |
| 9 | Word Challenge | 2–8 | 3–8 min |
| 10 | Secret Impostor | 4–12 | 10–20 min |
| 11 | XO | 2 | 1–3 min |
| 12 | Compatibility Game | 2 | 5–10 min |
| 13 | Guess the Emoji | 2–8 | 3–8 min |
| 14 | Four in a Row | 2 | 3–5 min |
| 15 | Memory Match | 2–4 | 3–5 min |
| 16 | Draw & Guess | 3–10 | 10–15 min |
| 17 | Quick Reflex | 2–6 | 1–3 min |
| 18 | Finish the Phrase | 2–8 | 5–10 min |
| 19 | Riddles | 2–8 | 5–10 min |
| 20 | The Egyptian Challenge | 2–10 | 10–20 min |

Player counts, game duration and scoring are proposed configurable defaults.

### 5.3 Detailed game mechanics

#### Game 01 — Egyptian Trivia

Players answer timed multiple-choice questions from categories such as history, geography, food, culture and general knowledge.

Default match configuration: 10 questions, four answer options and 15 seconds per question.

A correct answer earns 100 base points and a maximum of 50 additional speed points. Incorrect or missing answers earn zero.

$$
S=100+\left\lfloor50\times\frac{t_{\mathrm{remaining}}}{t_{\mathrm{limit}}}\right\rfloor
$$

This formula applies only to correct answers. Ranked matches need calibrated latency handling, with accuracy-only scoring available to avoid unfair network advantages.

For a 15-second round, an answer with 8 seconds remaining scores 126 points. Correct answers are never sent to clients before the round ends.

#### Game 02 — Who Knows Me Best?

One player becomes the subject. They answer a personal but appropriate question privately, while other players predict the answer.

For example: What's Ahmed's favorite food?

Once all participants answer or the timer expires, the real answer is revealed. Correct predictions earn points. The subject rotates between players.

Users can skip uncomfortable questions without penalty. Guests can play without publicly discoverable profiles.

#### Game 03 — Egyptian Movies

Multiple categories include movie names, actors, plot descriptions, release periods and famous characters.

Rounds may use original or appropriately licensed visual material. Movie clips, photographs and audio must not be copied into the game without suitable rights.

Correct answers earn points. Difficulty can increase each round.

#### Game 04 — Football Quiz

Timed football questions cover Egyptian clubs, national teams, international competitions, historical players and major achievements.

Question records contain verified facts, source references and review dates. Current-season questions are maintained separately to prevent outdated answers.

#### Game 05 — Bluff Master

The server presents an unusual question. Players submit plausible false answers. The server combines them with the correct answer and randomizes the choices.

Players receive points for identifying the correct answer and for convincing other players to select their bluff.

Duplicate or inappropriate answers are rejected. Players cannot vote for their own bluff.

#### Game 06 — Truth or Dare

Each player chooses truth, dare or skip. The server selects an appropriate prompt from a moderated question library.

No forced participation, sexual coercion, dangerous challenges, humiliation, disclosure of private information or mandatory media uploads.

The host can choose a category, but each participant controls their own participation.

#### Game 07 — Would You Rather

Players select one of two scenarios. Results reveal the group's distribution after the voting period.

There is no objectively correct answer. The game emphasizes discussion and comparing personalities rather than ranking personal choices.

#### Game 08 — Most Likely To

Players vote for participants in lighthearted social scenarios.

Prompts avoid targeting protected characteristics, humiliating users or encouraging harassment. Participants can disable being nominated or leave the game.

Voting results are revealed in aggregate, unless the room explicitly enables a permitted non-anonymous mode.

#### Game 09 — Word Challenge

Players create valid words from a supplied letter set before the timer ends.

Arabic letters receive a documented normalization policy. The backend checks submitted words against a curated dictionary, prevents duplicate entries and calculates points according to word length and rarity.

#### Game 10 — Secret Impostor

Most players receive the same secret word. The impostor receives limited information.

Players submit clues, discuss and vote for the suspected impostor. The impostor wins if they avoid elimination or correctly identify the secret word according to the selected rule set.

The server delivers role-specific information privately.

#### Game 11 — XO

Standard 3×3 tic-tac-toe.

The server validates turns, occupied cells, winning lines and draws. Matchmaking supports casual, ranked and friend-challenge modes.

#### Game 12 — Compatibility Game

Two consenting players answer the same questionnaire independently.

The system reveals similarities and differences after both finish. It produces a shared-answer summary, not a psychological diagnosis or scientifically validated prediction of romantic success.

Users can decline questions and choose whether their results are shared.

#### Game 13 — Guess the Emoji

An emoji sequence represents a movie, expression, place, proverb or object. Players submit a guess.

The question system supports multiple accepted Arabic and English spellings.

#### Game 14 — Four in a Row

Players alternately drop pieces into a six-row, seven-column board.

The backend validates gravity, turn order and winning combinations. A full board without a winning combination produces a draw.

#### Game 15 — Memory Match

A server-generated board contains hidden pairs. Players reveal two tiles per turn, scoring for correct matches.

Unrevealed card values remain private to the server.

#### Game 16 — Draw & Guess

One player draws a secret word using a shared canvas. Other players submit guesses.

The drawing system synchronizes strokes in real time, limits event volume and supports reporting inappropriate drawings.

The drawer cannot use text or other prohibited clues according to the selected room rules.

#### Game 17 — Quick Reflex

Players respond to randomized visual cues.

Responses before the valid cue are rejected. The server measures responses within a fair latency-aware model. Extremely precise client-side timing is not considered trusted.

#### Game 18 — Finish the Phrase

Players complete Egyptian sayings, proverbs and everyday expressions.

The accepted-answer list includes reasonable spelling variations. Moderated original phrases should be preferred over copyrighted song lyrics.

#### Game 19 — Riddles

Timed logic and cultural riddles, with optional hints.

Using a hint reduces available points. Multiple acceptable answers can be configured by the content administrator.

#### Game 20 — The Egyptian Challenge

A party-game playlist combining trivia, emoji guessing, riddles, social questions and word challenges.

The host chooses the included games, total rounds and difficulty. The shared engine coordinates transitions and aggregates scores.

### 5.4 Game room types

| Room type | Access |
| --- | --- |
| Public casual | Eligible registered players |
| Private casual | Secure invitation or room code |
| Friends only | Approved social connections |
| Ranked | Eligible registered accounts |
| Tournament | Registered tournament participants |
| Community | Authorized community members |
| Dating game | Two consenting eligible adults |
| Training | Single-player or practice mode where supported |

Private invitation codes should be difficult to guess, revocable and protected by rate limits.

### 5.5 Game lobby

A private lobby displays the selected game, invite code, share action, player count, each player's host/player role and readiness, and host actions to invite friends or start the game.

Hosts configure player limits, categories, difficulty, rounds, timers, spectators, permitted chat and access restrictions.

A host transfer mechanism handles disconnections. Ranked rooms cannot be arbitrarily manipulated by hosts.

### 5.6 Shared game state machine

```text
CREATED
LOBBY
COUNTDOWN
ROUND_ACTIVE
ROUND_RESOLVING
ROUND_RESULTS
MATCH_FINISHED
RESULTS_PERSISTED
CLOSED
```

Round results loop back to the next round until the game ends. Cancellation and recovery transitions also exist.

### 5.7 Game engine architecture

Every game implements a shared, versioned engine interface.

```typescript
interface GameModule<State, Action, View> {
  id: string;
  version: string;

  createInitialState(
    config: GameConfig,
    players: Player[]
  ): State;

  validateAction(
    state: State,
    playerId: string,
    action: Action
  ): ValidationResult;

  applyAction(
    state: State,
    playerId: string,
    action: Action
  ): State;

  onDeadline(state: State): State;

  getPlayerView(
    state: State,
    playerId: string
  ): View;

  getResult(state: State): GameResult | null;
}
```

The engine is responsible for authoritative state, player permissions, timers, scoring, reconnection, matchmaking, result persistence, game versions and anti-cheat controls.

Individual modules only implement game-specific rules.

#### Reliability requirements

An active match has one authoritative state owner. Each accepted action receives a unique ID and increments the match state version. The server rejects duplicated, invalid, stale or unauthorized actions.

State snapshots and accepted actions are persisted sufficiently to recover interrupted games. A client reconnects using its last observed version and receives a new personalized state snapshot when necessary.

Results, XP, ratings and coins are awarded exactly once at the business-logic level using transactions and unique idempotency constraints.

### 5.8 Game results and viral sharing

The final results screen contains rankings, player scores, correct answers where appropriate, XP earned, rewards, statistics, rematch, challenge a friend, share to story and share via external messaging.

Share cards must exclude private information unless the user explicitly chooses to include it.

Invitation attribution connects the new room to the player who shared the challenge. This allows Lamma to measure how existing players generate new groups.

Frontend: `/games`, `/games/[slug]`, `/games/create`, `/join/[token]`, `/game-room/[id]`, `/match/[id]`, `/results/[id]`, `/games/history`.

Database: `game_definitions`, `game_versions`, `game_configs`, `game_rooms`, `game_room_members`, `game_invites`, `game_matches`, `game_rounds`, `game_actions`, `game_snapshots`, `game_results`, `question_bank`, `question_translations`, `question_reviews`, `matchmaking_tickets`.

## 6. Chats and communication — المحادثات

Lamma should include a complete messaging system that connects friendships, gaming, communities and dating.

### 6.1 Messaging interface

The chat inbox supports All, Friends, Groups and Requests tabs. Each row shows the avatar, conversation name, most recent message or activity, timestamp and unread count.

### 6.2 Supported conversation types

| Conversation type | Behavior |
| --- | --- |
| Direct chat | Two registered users |
| Group chat | Multiple authorized members |
| Dating chat | Mutual match or approved interaction |
| Community chat | Authorized community participants |
| Game room chat | Temporary game-related conversation |
| Social room chat | Live room text discussion |
| Support conversation | User and authorized support team |
| System conversation | Official service messages |

Each conversation type defines its own membership, permissions, history visibility and moderation rules.

### 6.3 Message functionality

| Feature | Production behavior |
| --- | --- |
| Text | Arabic, English, emojis, mixed direction |
| Photos | Validated attachments with thumbnails |
| Video | Compressed and streamed |
| Voice notes | Recording, playback and speed adjustment |
| GIFs | Approved licensed integration |
| Stickers | Standard and purchased packs |
| Replies | Reference specific messages |
| Reactions | Add or remove emoji reactions |
| Forwarding | Restricted to eligible content |
| Editing | Proposed 15-minute window |
| Delete for me | Hide from current user's view |
| Delete for everyone | Remove content within applicable policy |
| Read receipts | Privacy-controlled |
| Typing indicator | Temporary real-time state |
| Pin messages | According to conversation permissions |
| Search | Search permitted message history |
| Mute | Configurable time or indefinite |
| Archive | Remove from main inbox without deleting |
| Block | Prevent further unauthorized contact |
| Report | Submit selected content for review |
| Game invitation | Interactive message opening a game room |
| Story reply | Linked reply to a permitted story |
| Virtual gift | Validated gift transaction |

Proposed initial limits are 4,000 characters per text message, 15 MB per photo, 50 MB per video and three minutes per voice note. These limits should be adjustable after bandwidth and moderation testing.

### 6.4 Conversation screen

A conversation header shows avatar, name and permitted presence. The timeline mixes text, emoji, voice notes and interactive game-invitation cards. The composer supports applicable media and message actions.

### 6.5 Message delivery

```text
Client creates unique message ID
            ↓
Displays pending message
            ↓
Server validates sender and permissions
            ↓
Database transaction saves message
            ↓
Server acknowledges committed message
            ↓
Realtime broadcast / offline notification
            ↓
Recipient acknowledges delivery
            ↓
Recipient opens conversation
            ↓
Read receipt, if permitted
```

Message ordering uses a server-assigned sequence number within each conversation.

When a connection is interrupted, the client requests messages after its last confirmed sequence number. This prevents missing messages and duplicate display.

Socket.IO's standard delivery behavior is not a durable message-delivery guarantee, so persistence and recovery must be implemented in the application.

### 6.6 Message requests

Strangers cannot automatically enter the main inbox.

They submit a message request with a limited initial message. The recipient can accept, decline, block or report it.

Until accepted, the sender cannot repeatedly message, call or send unrestricted attachments.

### 6.7 Group conversations

Proposed group capacity: 100 participants.

Groups support an owner, administrators and members. Administrators control membership, permissions, name, image, pinned messages, invitations and restrictions.

Users removed from a group cannot receive future messages. Access to previous history depends on the group's disclosed history policy.

### 6.8 Voice and video calls

Direct calls, group calls and dating calls are included in the full production feature set.

Call functionality includes ringing, accept/decline, missed calls, microphone and camera controls, audio-device selection, call duration, reconnection and optional screen sharing where the browser supports it.

Call invitations expire after a proposed 30-second ringing period.

Use WebRTC and LiveKit for media transport. Calls are not recorded by default.

Egyptian telecom licensing and network accessibility require review before enabling production voice and video features. The Ministry of Communications and Information Technology identifies licensing requirements for regulated telecommunications services, but this alone does not establish whether Lamma's exact implementation requires a license.

### 6.9 Message privacy

The proposed architecture uses encrypted transport and encrypted server-side storage, with restricted and audited access for authorized safety and support purposes.

This is not end-to-end encryption, and Lamma must not advertise it as such. True end-to-end encryption would require a separate, independently reviewed protocol and a compatible moderation and multi-device recovery design.

Frontend: `/chats`, `/chats/[id]`, `/chats/requests`, `/chats/new`, `/groups/create`, `/calls/[id]`, `/calls/history`.

Database: `conversations`, `conversation_members`, `conversation_roles`, `messages`, `message_attachments`, `message_reactions`, `message_receipts`, `conversation_reads`, `message_requests`, `conversation_preferences`, `calls`, `call_participants`.

## 7. Dating, matches and secret crushes — التعارف

Dating is an independent, optional section of Lamma. Joining Lamma does not automatically create a dating profile.

### 7.1 Dating onboarding

Before entering dating, users must satisfy the applicable age-assurance requirements, opt into the dating feature, review its safety rules and establish dating preferences.

A self-reported birthday alone is not sufficient for production age assurance. Any external age-verification vendor must undergo legal, security and privacy review.

### 7.2 Dating navigation

| Tab | Function |
| --- | --- |
| Discover | Eligible romantic profiles |
| Likes | Received and sent interactions according to visibility rules |
| Matches | Mutual matches |
| Secret crush | Private romantic interests |
| Blind date | Anonymous introductory games |
| Compatibility | Questionnaire and results |
| Dating profile | Edit dating-specific information |
| Preferences | Control discovery criteria |

### 7.3 Discovery interface

The dating card presents permitted profile photos, display name and age, approximate location, shared-interest count, answer-similarity score, selected interests and dating biography. Core actions are Pass, Play and Like, with direct access to Matches, Crushes and Blind Dates. Mock profiles must be clearly illustrative and not represent real people.

### 7.4 Dating profile information

Users can configure which eligible profile photos appear in dating, add a dating biography, answer optional prompts, choose interests and control approximate location visibility.

The dating profile references the user's primary Lamma account rather than creating a disconnected identity.

Phone numbers, email addresses, legal names, exact locations and unreciprocated romantic interests remain private.

### 7.5 Matching algorithm

The system first filters eligible candidates using age assurance, opt-in state, mutual preference compatibility, blocks, suspensions, discovery settings and applicable geographic restrictions.

Eligible candidates are ranked using shared interests, questionnaire similarity, recent availability, language and discovery diversity.

| Compatibility signal | Proposed weight | Example score |
| --- | --- | --- |
| Interests | 30% | 85% |
| Questionnaire values | 30% | 90% |
| Lifestyle | 25% | 70% |
| Game preferences | 15% | 80% |

This is a proposed configurable scoring model. It measures answer similarity, not relationship success. Missing answers should reduce confidence instead of being silently treated as zero.

### 7.6 Likes and mutual matches

User A likes User B. The backend records the interaction privately. If User B independently likes User A, the server atomically creates one mutual match.

Both users receive a notification. The dating conversation becomes available according to consent and messaging rules.

Unmatching closes the dating interaction without automatically removing an existing separate friendship.

### 7.7 Secret crush

Users can select up to five eligible opted-in dating profiles as secret crushes, withdraw selections and replace them subject to anti-abuse limits.

A one-sided crush remains private with no identity disclosure. A mutual crush creates a match and notifies both users.

Premium membership must not expose one-sided secret crushes.

Users cannot select blocked users, non-participating users or accounts that fail age-assurance requirements.

### 7.8 Blind date experience

Blind dates are designed as consensual, game-first sessions.

```text
Enter blind-date queue
         ↓
Eligibility and preference checks
         ↓
Both participants accept
         ↓
Anonymous introduction
         ↓
Three compatibility mini-games
         ↓
Optional conversation
         ↓
Each independently chooses whether to match
         ↓
Mutual acceptance reveals eligible profiles
```

Participants can exit, decline or report at any time. Profile revelation occurs only after the required mutual consent.

Anonymous sessions must not become unrestricted random stranger video chat. Voice or video requires additional acceptance.

### 7.9 Dating premium features

Proposed premium options include additional discovery filters, profile customization, more eligible discovery opportunities, optional profile boosts and an expanded compatibility summary.

Premium features cannot bypass another user's preferences, blocks, privacy choices, age restrictions or message consent.

Frontend: `/dating`, `/dating/onboarding`, `/dating/discover`, `/dating/matches`, `/dating/likes`, `/dating/crushes`, `/dating/blind-date`, `/dating/compatibility`, `/dating/profile`, `/dating/preferences`.

Database: `dating_profiles`, `dating_preferences`, `age_assurance_records`, `dating_interactions`, `dating_matches`, `secret_crushes`, `compatibility_questions`, `compatibility_answers`, `compatibility_results`, `blind_date_sessions`, `blind_date_participants`.

## 8. Discover, friendship and communities

Discover is the non-romantic social network of Lamma.

### 8.1 Discovery tabs

| Tab | Content |
| --- | --- |
| For you | Personalized friendship suggestions |
| People | Search and browse eligible people |
| Friends | Current friends |
| Requests | Incoming and outgoing requests |
| Recent players | People encountered in games |
| Communities | Interest-based groups |
| Universities | Optional university communities |
| Events | Public eligible events |

### 8.2 People discovery

Users can filter by interests, language, approximate governorate, preferred games and community memberships where voluntarily disclosed.

The system never permits searching for users by private phone number, email, exact coordinates or hidden dating preferences.

Profile cards contain a display name, permitted photo, public interests, mutual-friend count where allowed, gaming highlights and available contact actions.

### 8.3 Friendship lifecycle

```text
NO_RELATIONSHIP
       ↓
REQUEST_PENDING
       ├── ACCEPTED → FRIENDS
       ├── DECLINED
       ├── CANCELLED
       └── EXPIRED

FRIENDS → UNFRIENDED
ANY STATE → BLOCKED
```

A friendship is a symmetric relationship represented by a canonical pair of user IDs with a uniqueness constraint.

Friend requests are rate-limited. Declined requests cannot immediately be resent repeatedly.

### 8.4 Communities

Communities are persistent groups, unlike temporary game or voice rooms. Examples include Egyptian Movie Lovers, Football Arena, Cairo Gamers and Night Lamma.

Community functionality includes public and private membership, announcements, discussion posts, group chats, scheduled voice rooms, game events, leaderboards, membership requests and moderation.

Community roles are owner, administrator, moderator and member.

Creators configure a name, description, category, language, profile image, cover image, membership rules and visibility.

Community posts support text, photos, polls and game invitations. They have their own reporting and moderation lifecycle.

Frontend: `/discover`, `/people`, `/friends`, `/friends/requests`, `/communities`, `/communities/create`, `/community/[id]`, `/events/[id]`.

Database: `friendships`, `friend_requests`, `communities`, `community_members`, `community_roles`, `community_posts`, `community_comments`, `community_reactions`, `community_invites`, `community_bans`, `interests`, `user_interests`.

## 9. User profiles — البروفايل

The profile is the permanent identity layer across the whole application. It can display the user's name and handle, optional age and city, level and title, biography, friend/game/win counts, editable profile action, gallery capacity and achievements.

### 9.1 Profile fields

| Field | Visibility |
| --- | --- |
| Permanent user ID | Internal |
| Username | Public according to profile visibility |
| Display name | Public according to profile visibility |
| Full name | Private by default |
| Phone number | Private |
| Email address | Private |
| Date of birth | Private |
| Displayed age | Optional outside dating |
| Gender | User-controlled |
| Biography | User-controlled |
| Profile photograph | User-controlled |
| Gallery | User-controlled |
| City/governorate | Optional |
| Interests | User-controlled |
| Friend count | User-controlled |
| Friends list | User-controlled |
| Joined date | Optional display |
| Online status | Privacy-controlled |
| Last seen | Privacy-controlled |
| XP and level | User-controlled visibility |
| Skill rankings | Visible in applicable competitions |
| Achievements | User-controlled |
| Dating participation | Private outside dating |
| Account verification labels | Precisely describe what was verified |

### 9.2 Photo management

Mandatory requirements:

- One editable profile photo.
- Maximum 10 gallery photos, excluding the primary profile photo.
- Users can upload, replace, reorder and delete their gallery photos.

Production photo processing supports cropping, rotation, compression, thumbnail generation, format conversion, caption editing, upload progress, retry and individual-photo visibility.

| Property | Proposed limit |
| --- | --- |
| Maximum original photo size | 15 MB |
| Profile display image | 512×512px |
| Gallery processing resolution | Up to 1,600px on long edge |
| Formats | JPEG, PNG, WebP, HEIC if supported by processing |
| Metadata | Strip EXIF location and device details |
| Storage | Private object storage |
| Delivery | Authorized CDN/media access |
| Moderation | Automated checks and human review where required |

The 10-photo limit is enforced transactionally by the server, not just through the upload interface.

### 9.3 Profile customization

Users can choose themes, profile frames, badges, backgrounds and earned cosmetic items.

Cosmetics must not imitate official verification, administrator or moderator badges.

Premium profile customization changes presentation rather than providing inappropriate access to other users.

Frontend: `/u/[username]`, `/profile/me`, `/profile/edit`, `/profile/gallery`, `/profile/achievements`, `/profile/statistics`.

Database: `user_profiles`, `user_photos`, `profile_preferences`, `profile_customizations`, `user_statistics`, `achievements`, `user_achievements`, `user_privacy_settings`.

## 10. Stories — الحالات

Stories provide lightweight daily social engagement.

### 10.1 Story types

Core types include text, photo/video media, challenges and game results. Additional types include polls, questions, room invitations, achievements, tournament results and community announcements.

### 10.2 Story editor

The editor supports a text canvas, background colors, media uploads, cropping, video trimming, emoji, stickers, drawing, text overlays, preview and audience selection.

Proposed limits: 30 seconds per video story, 30 MB per video upload and 20 published story items per account per rolling 24-hour period.

Music can be added only through appropriately licensed media.

### 10.3 Story viewing experience

The viewer displays full-screen vertical media, progress indicators, pause, next/previous, swipe navigation, reactions, replies, report, mute and eligible interactive buttons.

The creator can see authorized viewer statistics and reactions. Viewer information is not publicly exposed.

Story replies enter the messaging system only when the relevant conversation permissions allow it.

### 10.4 Story retention — exact requirement

Six-month retention begins when the story is published. The system stores `published_at`, `expires_at` and `delete_at`.

```sql
expires_at = published_at + INTERVAL '24 hours'
delete_at  = published_at + INTERVAL '6 months'
```

All times use UTC, with six calendar months calculated consistently according to the retention policy.

At 24 hours, the backend rejects ordinary viewer access even if the expiration worker has not yet executed.

At six months, deletion jobs remove the media, thumbnails, database record, views and reactions unless a narrowly defined legal preservation requirement applies.

Previously issued media URLs must have expiration times consistent with story access. Expiring the database record alone is insufficient.

### 10.5 Story archive and audience controls

Proposed audience settings: everyone eligible, friends, close friends, custom audience and selected exclusions.

Expired stories may be available to the owner in a private archive for the remainder of the six-month period. Users can delete stories earlier.

Users must be informed that although Lamma restricts access after expiration, it cannot guarantee that another user has not captured the content.

Frontend: `/stories/create`, `/stories/view/[id]`, `/stories/archive`, `/stories/[id]/insights`.

Database: `stories`, `story_media`, `story_audiences`, `story_exclusions`, `story_views`, `story_reactions`, `story_polls`, `story_poll_votes`, `close_friends`.

## 11. Social rooms — اللمات

Lamma Rooms are live, persistent or temporary social gatherings.

### 11.1 Room discovery

Users browse active rooms, friends' rooms, community rooms, scheduled events, trending topics and invitations.

Room cards show the room name, category, host, permitted participant count, language, available speaking capacity and access type.

### 11.2 Live room interface

A live room displays its title, participant count and language; visually distinguishes the host, speakers and moderators; provides an audience list and room activity; and presents actions such as Raise Hand, Mute, Chat, Play and Leave.

### 11.3 Room modes

| Type | Access |
| --- | --- |
| Public room | Eligible registered adults |
| Friends room | Host's permitted friends |
| Private room | Invitation-only |
| Community room | Eligible members |
| University room | Authorized community participants |
| Game gathering | Game-related social session |
| Discussion | Topic-based room |
| Scheduled event | Registered attendees |
| Speed dating | Opted-in, age-assured and moderated adults |

### 11.4 Room management

A room includes a host, co-hosts, moderators, speakers and listeners.

Host controls include accepting speaking requests, changing participant roles, muting microphones, removing users, banning accounts from the room, disabling chat, locking the room, transferring ownership, starting games and ending the gathering.

Participants can mute other speakers locally, report abusive behavior, leave and choose their own microphone permissions.

No host or administrator should be able to remotely activate another person's microphone or camera without their consent.

### 11.5 Capacity and technical design

| Resource | Proposed starting limit |
| --- | --- |
| Simultaneous speakers | 12 |
| Standard room listeners | 100 |
| Moderated event audience | Up to 500, after load validation |
| Direct group call | Up to 8 participants |
| Room title | 80 characters |
| Room description | 500 characters |

LiveKit manages real-time audio/video using WebRTC. It supports self-hosted deployment with trusted TLS certificates and TURN connectivity.

The Lamma backend issues short-lived room tokens containing narrowly scoped participation permissions. Redis manages transient presence, while PostgreSQL stores durable ownership, membership and moderation information.

Room bans trigger immediate revocation and disconnection at the media server. A previously issued token must not permit a banned participant to return.

Frontend: `/rooms`, `/rooms/create`, `/rooms/[id]`, `/rooms/scheduled`, `/rooms/history`.

Database: `social_rooms`, `social_room_members`, `social_room_roles`, `room_speaking_requests`, `room_bans`, `room_events`, `room_reports`, `room_schedules`.

## 12. Battles, tournaments and competitive gaming

Battles use the same game engine as casual gaming, with additional competitive rules, skill ratings and tournament management.

### 12.1 Battle modes

| Mode | Description |
| --- | --- |
| 1v1 | Direct competition between two players |
| 2v2 | Pair competition |
| Squad battle | Teams of friends competing |
| Ranked | Matchmaking based on skill |
| University league | University community competitions |
| Community battle | Competition between communities |
| Daily challenge | Shared daily game configuration |
| Tournament | Structured bracket or group-stage competition |
| Seasonal league | Long-term rankings |
| Friendly challenge | Unranked invitation-based competition |

### 12.2 Battle screen

The battle interface shows mode and game, both players or teams, ranks, scores, round progress and current streak while keeping game actions prominent.

### 12.3 Rating and ranking system

XP measures account progression. Skill rating measures competitive performance. They are independent.

| Rank | Proposed rating |
| --- | --- |
| Bronze | 0–999 |
| Silver | 1,000–1,499 |
| Gold | 1,500–1,999 |
| Platinum | 2,000–2,499 |
| Diamond | 2,500–2,999 |
| Lamma Legend | 3,000+ |

New ranked players receive a provisional rating. Individual game categories can maintain independent ratings.

A configurable Elo-based implementation is sufficient for initial 1v1 competitive ranking.

$$
E_A=\frac{1}{1+10^{(R_B-R_A)/400}}
$$

$$
R'_A=R_A+K(S_A-E_A)
$$

Here, $E_A$ is the expected result, $S_A$ is the actual result, and $K$ controls the magnitude of rating changes. With a rating of 1600 against an 1800 opponent, a win at $K=32$ illustrates a change of approximately +24 to 1624. Production ratings require calibration and anti-abuse testing.

### 12.4 Tournament management

Tournaments support single elimination, double elimination, round robin, group stages and finals.

Tournament administrators configure registration periods, eligibility, participant capacity, game rules, scheduling, seeding, tie-breaking and non-monetary rewards.

Tournament states include draft, published, registration open, registration closed, seeded, active, completed, canceled and archived.

Matches can handle forfeits, no-shows, disconnects, disputes and authorized result correction. Every administrative result correction is audited.

### 12.5 Competitive integrity

Ranked games use approved content versions, fixed competitive configurations, server-authoritative results, suspicious-performance detection and abuse reporting.

The system monitors repeated opponents, collusive losses, account sharing, automated answers, reward farming and impossible client actions.

Suspicious activity triggers review rather than automatically proving cheating.

No cash-out, real-money wagering, paid competitive stakes or tradable prize currency is included in this specification.

Frontend: `/battles`, `/battles/ranked`, `/leaderboards`, `/tournaments`, `/tournaments/[id]`, `/teams`, `/seasons`.

Database: `player_ratings`, `rating_history`, `battle_matches`, `seasons`, `leaderboard_entries`, `teams`, `team_members`, `tournaments`, `tournament_entries`, `tournament_brackets`, `tournament_matches`, `competitive_disputes`.

## 13. Economy, store, premium and rewards

Lamma should have an internal entertainment economy rather than a financial trading system.

### 13.1 Economy components

| Component | Purpose |
| --- | --- |
| XP | Account progression |
| Levels | Visible progression milestones |
| Earned coins | Non-cash gameplay rewards |
| Purchased credits | Optional purchased cosmetic currency |
| Skill rating | Competitive ability |
| Achievements | Permanent accomplishments |
| Inventory | Owned cosmetics and game packs |
| Gifts | Non-cash cosmetic gifts |
| Missions | Optional activity objectives |
| Lamma Plus | Premium subscription |

Earned coins and purchased credits should have separate ledger balances. Neither is withdrawable as money or exchangeable between users.

### 13.2 Proposed level progression

Level progression uses a versioned XP curve. An illustrative level 11 account may have 5,500 total XP and require another 1,100 XP for level 12. Actual thresholds remain configurable.

### 13.3 Reward rules

| Activity | Example XP | Example coins |
| --- | --- | --- |
| Finish a casual game | 20 | 5 |
| Win an eligible game | 40 | 10 |
| Complete a daily mission | 50 | 20 |
| Earn an achievement | 100 | 30 |
| Finish an eligible ranked battle | 40 | 10 |
| Win a tournament | Configurable | Configurable |
| Complete onboarding | 100 | 25 |

Rewards are subject to daily limits, verified participation and anti-farming rules.

Lamma should not award coins simply for sending large numbers of messages, liking dating profiles or uploading photos. That would incentivize spam and intrusive behavior.

### 13.4 Store UX

The store shows wallet balance, a Lamma Plus promotion and categorized cosmetic products such as profile frames, themes, stickers and animated badges. Prices shown in mocks are illustrative and not finalized store economics.

### 13.5 Store catalog

The store can sell profile frames, animated themes, sticker packs, original game packs, celebration effects, cosmetic gifts and premium subscription benefits.

Every product has an ID, price version, currency, description, preview, availability period, ownership rules and refund policy.

Purchased entitlements are server-side records, not flags stored solely in browser storage.

### 13.6 Lamma Plus

| Benefit | Free account | Plus |
| --- | --- | --- |
| Core games | Yes | Yes |
| Chats and friendships | Yes | Yes |
| Core dating | Yes | Yes |
| Ten gallery photos | Yes | Yes |
| Stories | Yes | Yes |
| Safety and privacy tools | Yes | Yes |
| Premium game packs | Limited | Included packs |
| Exclusive profile themes | Limited | Yes |
| Advanced statistics | Basic | Expanded |
| Additional cosmetics | Limited | Yes |
| Advanced discovery filters | Basic | Expanded |
| Advertising removal | — | Yes, if ads are introduced |

Safety controls, account recovery and basic privacy are never paid features.

### 13.7 Payments

An Egyptian payment provider such as Paymob is a candidate for hosted online checkout, subject to merchant approval and commercial terms. Paymob supports web payments and local payment methods.

```text
Select product
      ↓
Backend creates priced order
      ↓
Payment-provider hosted checkout
      ↓
Payment-provider verified webhook
      ↓
Validate amount, currency and order
      ↓
Atomic entitlement or wallet transaction
      ↓
Receipt and order completion
```

Lamma must never trust a browser redirect as proof of payment.

Payment processing includes pending, paid, failed, canceled, refunded, partially refunded and disputed states. Webhook events must be deduplicated, verified and reconciled against provider records.

Lamma should not store full payment-card numbers or security codes.

### 13.8 Wallet ledger

Every balance change is recorded as an immutable ledger transaction containing a wallet ID, currency type, signed amount, reason, source event ID, timestamp and idempotency key.

Balances are updated atomically. Refunds and corrections produce compensating transactions rather than silently modifying financial history.

Frontend: `/store`, `/wallet`, `/rewards`, `/missions`, `/inventory`, `/plus`, `/checkout`, `/orders`, `/billing`.

Database: `wallets`, `wallet_transactions`, `reward_rules`, `reward_claims`, `xp_events`, `missions`, `user_missions`, `catalog_products`, `catalog_prices`, `inventory_items`, `entitlements`, `orders`, `payment_attempts`, `payment_webhooks`, `refunds`, `subscriptions`, `subscription_events`, `gifts`.

## 14. Notifications and universal search

### 14.1 Notification center

Notifications are grouped into social, messaging, games, dating, rooms, rewards, communities, security and system announcements.

Typical items include a new mutual match, a game invitation, a friend request, an unlocked achievement and a new account login.

### 14.2 Delivery channels

| Channel | Usage |
| --- | --- |
| In-app | All eligible notifications |
| Web push | User-authorized notifications |
| Email | Security, receipts, recovery and optional updates |
| WhatsApp | Only explicitly approved, consented use cases |
| Live socket | Current online session |

Notification delivery respects privacy preferences, quiet hours, conversation mute settings, deduplication, expiration and frequency limits.

Users can mark notifications as read, clear them, change categories and disable optional external delivery.

Security notifications cannot be disabled in a way that defeats essential account protections.

### 14.3 Universal search

One global search bar searches permitted users, games, communities, rooms, tournaments and applicable conversations.

Search results are categorized, paginated and permission-filtered.

Use normalized Arabic and English search fields, spelling tolerance and PostgreSQL indexes. A separate search cluster can be introduced once measured demand requires it.

Private chats, crushes, hidden profiles and inaccessible content must never enter a publicly searchable index.

Database: `notifications`, `notification_preferences`, `notification_deliveries`, `push_subscriptions`, `search_documents`, `search_preferences`.

## 15. Settings, privacy and support

Settings consolidate every account-level preference.

| Category | Settings |
| --- | --- |
| Account | Name, username, email, phone |
| Security | Password, passkeys, login activity, active devices |
| Profile | Visibility, age display, interests |
| Gallery | Audience and individual-photo visibility |
| Stories | Audience, exclusions, archive |
| Friends | Who can send requests, friends-list visibility |
| Messages | Message requests, read receipts, last seen |
| Calls | Who can call, microphone/camera preferences |
| Dating | Pause, preferences, profile, delete dating data |
| Rooms | Invitations and audio preferences |
| Notifications | Categories, channels, quiet hours |
| Appearance | Dark, light, system |
| Language | Arabic, English |
| Accessibility | Reduced motion, text preferences |
| Data saver | Media autoplay and download quality |
| Purchases | Orders, receipts, subscriptions |
| Blocked accounts | Review and unblock |
| Privacy rights | Export, correction, deletion requests |
| Support | Tickets, help center, appeals |
| Legal | Terms, privacy policy, community guidelines |

### 15.1 Blocking behavior

Blocking is a platform-wide policy, not a frontend visibility toggle.

It prevents unauthorized direct messages, calls, friend requests, dating discovery, crushes, story access and invitations.

Shared public rooms and group conversations require carefully defined behavior so blocked users cannot exploit group participation to continue harassment.

The system should not explicitly notify someone that they have been blocked.

### 15.2 Account deletion

Account deletion requires reauthentication. The user receives a clear explanation of deleted data, any applicable retention obligations, subscription handling and effects on shared conversations.

The account immediately becomes unavailable to other users when deletion is initiated, with final erasure following the approved deletion workflow.

There is no automatic restoration through logging in after final deletion.

### 15.3 Support center

Support includes searchable help articles, issue categories, ticket submission, attachments, status tracking, human responses, account appeals and payment disputes.

Support agents receive only the access necessary to resolve their assigned case.

Database: `user_settings`, `user_blocks`, `user_mutes`, `support_tickets`, `support_ticket_messages`, `data_export_requests`, `account_deletion_requests`, `policy_acceptances`.

## 16. Trust and safety

Trust and safety must be operational before real users receive unrestricted access to the platform.

### 16.1 Moderation system

Every eligible profile, photo, story, message, game submission, community post, room and account provides a report mechanism.

Report categories include harassment, threats, impersonation, scam, spam, sexual harassment, suspected underage participation, prohibited media, dangerous behavior, privacy violations, hate or abuse, and cheating.

### 16.2 Moderation pipeline

```text
Content submitted or reported
             ↓
Automated safety signals
             ↓
Risk prioritization
             ↓
Moderator assigned
             ↓
Evidence and policy review
             ↓
Enforcement decision
             ↓
User notification
             ↓
Appeal or case closure
```

AI moderation can assist with Arabic, Egyptian slang, Franco-Arabic and mixed-language content. However, context-dependent decisions, serious accusations and account penalties require appropriate human oversight.

### 16.3 Enforcement actions

| Severity | Possible action |
| --- | --- |
| Low | Content removal or educational warning |
| Moderate | Temporary feature restriction |
| Serious | Account suspension |
| Repeated or severe | Permanent account removal |
| Urgent safety incident | Immediate protection and specialist escalation |

Moderators must select the applicable policy reason and record a decision. Users receive an explanation where appropriate and an appeal path.

### 16.4 Live room safety

Voice rooms need immediate host moderation, participant reporting, emergency removal controls, trusted moderators and escalation to platform staff.

Continuous recording of all conversations is not recommended. Any evidence-capture functionality must be specifically disclosed, legally reviewed and proportionate to the safety purpose.

### 16.5 Abuse prevention

Authentication, messaging, discovery, uploads, room creation, invitation sending and competitive actions all have independent abuse limits.

Risk detection can use account history, unusual request patterns, duplicate submissions, compromised credentials, sudden account changes and confirmed enforcement history.

Do not expose sensitive user risk information to other ordinary users.

### 16.6 Moderator service targets

| Priority | Proposed response target |
| --- | --- |
| Credible imminent danger | Immediate escalation |
| Suspected child exploitation or serious safety incident | Urgent specialist handling |
| Active harassment in live rooms | Within minutes when reported |
| Ordinary harassment and abusive content | Within 24 hours |
| Spam and low-priority reports | Within 48 hours |
| Account appeals | Within 72 hours |

These are operational targets requiring actual staff coverage. They cannot be guaranteed by software alone.

Database: `reports`, `report_evidence`, `moderation_cases`, `moderation_decisions`, `enforcement_actions`, `appeals`, `risk_signals`, `moderator_assignments`, `moderation_audit_logs`.

## 17. Administration and owner control center

The administration dashboard is a separate application with restricted access. Its overview includes registered and active users, online users, live rooms, games in progress, open safety cases and operational health. All dashboard data shown in mockups is illustrative.

### 17.1 Admin sections

| Section | Controls |
| --- | --- |
| Overview | Platform metrics and health |
| Users | Search, account status, permitted profile review |
| Moderation | Reports, cases, sanctions, appeals |
| Games | Game definitions, configurations and versions |
| Question manager | Create, import, translate and approve questions |
| Communities | Community reports and restrictions |
| Social rooms | Room health and emergency management |
| Dating safety | Age-assurance status and assigned safety cases |
| Tournaments | Events, brackets and disputes |
| Economy | Catalog, reward rules, reconciliation |
| Payments | Orders, refunds, disputes and settlements |
| Subscriptions | Plans and entitlements |
| Campaigns | Featured banners and approved notifications |
| Support | Tickets and appeals |
| Analytics | Acquisition, engagement and retention |
| Infrastructure | Services, queues and availability |
| Authentication | Verification-provider availability and errors |
| Configuration | Versioned platform settings |
| Feature flags | Controlled release and emergency shutdown |
| Audit logs | Traceable privileged actions |
| Staff management | Roles, permissions and access review |

### 17.2 Admin permission matrix

| Role | User accounts | Moderation | Game content | Payments | Infrastructure |
| --- | --- | --- | --- | --- | --- |
| Owner | Oversight | Oversight | Oversight | Oversight | Oversight |
| Platform admin | Authorized | Limited | Authorized | Limited | Limited |
| Moderator | Assigned cases | Yes | No | No | No |
| Game manager | No | Game-related | Yes | No | No |
| Support agent | Assigned users | Escalate | No | Limited | No |
| Finance operator | Limited | No | No | Yes | No |
| Analyst | Aggregated only | Aggregated only | Metrics | Metrics | Metrics |
| DevOps engineer | Technical only | No | No | No | Yes |

Staff accounts use strong MFA, separate credentials, short privileged sessions and detailed access auditing.

Highly sensitive operations—such as bulk exports, large wallet adjustments, privilege changes and exceptional access to private data—should require approval or a documented emergency-access process.

The owner has business control, but ordinary owner-dashboard access should not provide a hidden unrestricted facility for reading users' private messages.

---

# Part II — Complete technical architecture

## 18. Production technology stack

I recommend a TypeScript-centered monorepo with a modular backend, independent background workers and specialized real-time media infrastructure.

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Frontend | Next.js | Web application and routing |
| UI | React | Interactive interfaces |
| Language | TypeScript | Shared typed development |
| Styling | Tailwind CSS | Responsive styling |
| Components | Customized shadcn/ui | Shared UI components |
| Animations | Motion | Interface transitions |
| Client state | Zustand | Local interaction state |
| Server state | TanStack Query | API queries and caching |
| Forms | React Hook Form | Form management |
| Validation | Zod | Shared request and form validation |
| Backend | NestJS | Business logic and REST API |
| Real-time | Socket.IO | Games, messaging and presence |
| Database | PostgreSQL | Durable relational data |
| ORM | Prisma | Database access and migrations |
| Cache | Redis | Temporary state and caching |
| Job queues | BullMQ | Background processing |
| Voice/video | LiveKit | WebRTC media transport |
| Image processing | Sharp | Image normalization |
| Video processing | FFmpeg | Video and audio conversion |
| Object storage | S3-compatible storage | User media |
| CDN | Approved CDN provider | Authorized media delivery |
| Authentication | Custom verification adapters | WhatsApp/SMS identity verification |
| Password hashing | Argon2id | Password security |
| API specification | OpenAPI | Backend/frontend contracts |
| Unit testing | Vitest | Logic verification |
| Browser testing | Playwright | End-to-end testing |
| Load testing | k6 | Infrastructure validation |
| Containers | Docker | Repeatable deployment |
| Reverse proxy | Caddy or Nginx | HTTPS and traffic routing |
| Infrastructure as code | Terraform/OpenTofu | Infrastructure provisioning |
| Monitoring | OpenTelemetry, Prometheus, Grafana | Service health |
| Error tracking | Sentry or approved equivalent | Error investigation |
| Version control | Git | Source management |
| CI/CD | GitHub Actions or equivalent | Testing and deployment |

Framework versions must be selected from maintained, compatible releases at implementation time and pinned in lockfiles.

Next.js supports containerized self-hosting and recommends using a reverse proxy for handling external traffic and associated security controls.

### 18.1 Why this stack?

A unified TypeScript environment enables shared interfaces between frontend, backend, game engine and validation packages.

PostgreSQL handles relationships and transactional consistency. Redis handles short-lived state, caching and coordination. LiveKit handles specialized media transmission that should not be implemented from scratch.

The architecture can scale without requiring every product module to become an independent microservice.

## 19. System architecture

The logical architecture consists of authorized services communicating directly with their required dependencies. Diagram connections are simplified in supporting architecture documents.

### 19.1 Deployable applications

| Application | Responsibility |
| --- | --- |
| `lamma-web` | Public and authenticated user application |
| `lamma-admin` | Staff and owner control center |
| `lamma-api` | REST API and core business logic |
| `lamma-realtime` | Socket connections and event broadcasting |
| `lamma-game-runtime` | Authoritative multiplayer game processing |
| `lamma-worker` | Background jobs |
| `lamma-media-worker` | Image, audio and video processing |
| `lamma-scheduler` | Scheduled tasks and reconciliation |
| `lamma-auth-gateway` | Verification-provider integration |
| `livekit` | Voice and video infrastructure |

These are deployment/process boundaries, not ten unrelated codebases. Shared packages and backend domain modules remain in one repository.

### 19.2 Architecture principles

Use PostgreSQL as the authoritative source for durable data. Redis is not the sole source for accounts, payments, results or other information that cannot safely be lost.

Critical business operations use transactions, uniqueness constraints and idempotency keys.

Cross-module operations use a transactional outbox: business data and the associated durable event are committed together. A background publisher distributes events after commitment.

The frontend cannot directly award rewards, approve dating matches, alter ratings, consume authentication challenges or set authoritative permissions.

## 20. Complete repository structure

```text
lamma/
│
├── apps/
│   ├── web/
│   │   ├── app/
│   │   │   ├── (public)/
│   │   │   ├── (auth)/
│   │   │   ├── (authenticated)/
│   │   │   │   ├── home/
│   │   │   │   ├── games/
│   │   │   │   ├── chats/
│   │   │   │   ├── dating/
│   │   │   │   ├── discover/
│   │   │   │   ├── communities/
│   │   │   │   ├── profile/
│   │   │   │   ├── stories/
│   │   │   │   ├── rooms/
│   │   │   │   ├── battles/
│   │   │   │   ├── tournaments/
│   │   │   │   ├── store/
│   │   │   │   ├── rewards/
│   │   │   │   ├── notifications/
│   │   │   │   └── settings/
│   │   │   └── join/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── providers/
│   │   ├── services/
│   │   ├── stores/
│   │   ├── styles/
│   │   └── public/
│   │
│   ├── admin/
│   │   ├── app/
│   │   ├── components/
│   │   └── features/
│   │
│   ├── api/
│   │   └── src/
│   │       ├── auth/
│   │       ├── accounts/
│   │       ├── profiles/
│   │       ├── friendships/
│   │       ├── communities/
│   │       ├── feed/
│   │       ├── discovery/
│   │       ├── search/
│   │       ├── messaging/
│   │       ├── calls/
│   │       ├── stories/
│   │       ├── media/
│   │       ├── dating/
│   │       ├── rooms/
│   │       ├── games/
│   │       ├── matchmaking/
│   │       ├── battles/
│   │       ├── tournaments/
│   │       ├── economy/
│   │       ├── payments/
│   │       ├── subscriptions/
│   │       ├── notifications/
│   │       ├── moderation/
│   │       ├── support/
│   │       ├── analytics/
│   │       ├── admin/
│   │       └── common/
│   │
│   ├── realtime/
│   ├── game-runtime/
│   ├── worker/
│   ├── media-worker/
│   ├── scheduler/
│   └── auth-gateway/
│
├── packages/
│   ├── database/
│   │   ├── prisma/
│   │   ├── migrations/
│   │   └── seeds/
│   ├── shared-types/
│   ├── validation/
│   ├── api-client/
│   ├── ui/
│   ├── design-tokens/
│   ├── localization/
│   ├── permissions/
│   ├── event-contracts/
│   ├── game-engine/
│   ├── game-modules/
│   │   ├── egyptian-trivia/
│   │   ├── who-knows-me/
│   │   ├── egyptian-movies/
│   │   ├── football-quiz/
│   │   ├── bluff-master/
│   │   ├── truth-or-dare/
│   │   ├── would-you-rather/
│   │   ├── most-likely-to/
│   │   ├── word-challenge/
│   │   ├── secret-impostor/
│   │   ├── xo/
│   │   ├── compatibility/
│   │   ├── guess-emoji/
│   │   ├── four-in-a-row/
│   │   ├── memory-match/
│   │   ├── draw-and-guess/
│   │   ├── quick-reflex/
│   │   ├── finish-the-phrase/
│   │   ├── riddles/
│   │   └── egyptian-challenge/
│   ├── security/
│   ├── observability/
│   └── config/
│
├── integrations/
│   ├── whatsapp/
│   ├── sms/
│   ├── email/
│   ├── livekit/
│   ├── payments/
│   ├── age-assurance/
│   └── media-moderation/
│
├── infrastructure/
│   ├── docker/
│   ├── terraform/
│   ├── reverse-proxy/
│   ├── monitoring/
│   ├── backup/
│   └── deployment/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   ├── security/
│   ├── load/
│   └── fixtures/
│
├── docs/
│   ├── product/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   ├── ux/
│   ├── security/
│   ├── operations/
│   └── decisions/
│
├── scripts/
├── .github/workflows/
├── .env.example
├── compose.yaml
├── compose.production.yaml
├── pnpm-workspace.yaml
├── turbo.json
├── package.json
├── pnpm-lock.yaml
├── AGENTS.md
└── README.md
```

This structure enables multiple Codex sessions to develop different modules while sharing agreed database, API, game-engine and UI contracts.

## 21. Production database design

The database is the most important long-term structural decision. A complete application of this scope will likely require well over 100 tables, although the final number depends on normalization and implementation choices.

### 21.1 Database domains

| Domain | Main entities |
| --- | --- |
| Identity | Users, verified identities, sessions, credentials |
| Social | Profiles, interests, friendships, blocks |
| Media | Assets, variants, upload sessions |
| Stories | Stories, audiences, views, reactions |
| Messaging | Conversations, messages, memberships |
| Calls | Call sessions and participants |
| Dating | Dating profiles, likes, crushes, matches |
| Communities | Communities, memberships, posts |
| Games | Rooms, matches, rounds, actions, results |
| Competition | Ratings, seasons, tournaments |
| Economy | Wallets, transactions, XP, entitlements |
| Commerce | Orders, payments, subscriptions |
| Notifications | Notifications and delivery preferences |
| Safety | Reports, evidence, sanctions, appeals |
| Administration | Staff, roles, permissions, audit events |
| Operations | Outbox events, configuration, job records |
| Analytics | Product events and aggregated metrics |

### 21.2 Entity relationship overview

The high-level model is user-centered, with identity, profile, social, messaging, dating, game, room, story, economy, safety and administration records connected through explicit ownership and permission relationships. The detailed schema also includes relationships between modules.

### 21.3 Core table specifications

The following describes the main durable records. Supporting tables listed in the individual sections supplement these schemas.

| Table | Essential fields |
| --- | --- |
| `users` | id, status, created_at, updated_at |
| `auth_identities` | id, user_id, provider, encrypted_identifier, lookup_hash, verified_at |
| `password_credentials` | user_id, password_hash, changed_at |
| `sessions` | id, user_id, token_hash, expires_at, revoked_at |
| `user_profiles` | user_id, username, display_name, private_name, birth_date, bio |
| `user_photos` | id, user_id, asset_id, photo_type, gallery_slot, status, visibility |
| `media_assets` | id, owner_id, storage_key, mime_type, bytes, status |
| `friendships` | user_low_id, user_high_id, created_at |
| `friend_requests` | id, sender_id, recipient_id, status |
| `user_blocks` | blocker_id, blocked_id, created_at |
| `stories` | id, user_id, story_type, published_at, expires_at, delete_at |
| `story_views` | story_id, viewer_id, first_viewed_at |
| `conversations` | id, type, status, next_sequence |
| `conversation_members` | conversation_id, user_id, role, joined_at, left_at |
| `messages` | id, conversation_id, sender_id, sequence, type, content, created_at |
| `dating_profiles` | user_id, enabled, assurance_status, preferences_version |
| `dating_interactions` | actor_id, target_id, action, created_at |
| `dating_matches` | id, user_low_id, user_high_id, status, matched_at |
| `secret_crushes` | actor_id, target_id, status, created_at |
| `game_rooms` | id, game_id, host_id, visibility, config, status |
| `game_matches` | id, room_id, game_version, state_version, status |
| `game_actions` | id, match_id, player_id, action_id, payload, accepted_at |
| `game_results` | match_id, player_id, score, placement, outcome |
| `player_ratings` | user_id, game_id, season_id, rating |
| `social_rooms` | id, owner_id, visibility, title, capacity, status |
| `wallets` | id, user_id, currency_type, balance |
| `wallet_transactions` | id, wallet_id, amount, source_id, reason, idempotency_key |
| `orders` | id, user_id, currency, amount_minor, status |
| `notifications` | id, user_id, type, payload, read_at, created_at |
| `reports` | id, reporter_id, target_type, target_id, reason, status |
| `audit_logs` | id, actor_id, action, resource, timestamp, metadata |
| `outbox_events` | id, type, payload, created_at, published_at |

### 21.4 Database invariants

| Requirement | Enforcement |
| --- | --- |
| One verified active phone identity per account identifier | Unique active identity index |
| Unique username | Normalized unique index |
| Maximum ten gallery photos | Ten numbered gallery slots with transactional reservation |
| One primary profile photo | Unique active primary-photo constraint |
| One friendship per pair | Canonical pair uniqueness |
| One active dating match per pair | Canonical pair uniqueness and status rules |
| One accepted answer per applicable round | Unique match/round/player/action constraint |
| One reward per eligible source event | Unique reward idempotency key |
| Nonnegative wallet balance | Transaction and database constraint |
| Ordered conversation history | Unique conversation/sequence constraint |
| Story visibility | Server-side expiration condition |
| Valid membership access | Authorization service and database relationship checks |

### 21.5 Indexing

Indexes are required for normalized usernames, identity lookup, friendship relationships, conversation membership, conversation sequence, story expiration, dating eligibility, active rooms, matchmaking status, moderation queues, notifications and payment-provider references.

Large append-only tables such as messages, analytics events and audit logs may use time-based partitioning when justified by measured volume.

Avoid indexing every column indiscriminately. Indexes increase write and storage costs.

### 21.6 Data representation

Use UUIDv7 or another suitable globally unique ID strategy. Store timestamps using timezone-aware PostgreSQL types in UTC.

Represent monetary values in integer minor units rather than floating-point numbers. Represent virtual balances as integers.

Use JSONB for versioned game configuration and flexible event payloads, but maintain normal relational columns for ownership, authorization, frequently queried fields and financial records.

## 22. REST API specification

Use versioned REST endpoints under `/api/v1`.

All APIs use validated request schemas, consistent responses, documented authorization, cursor pagination, standardized error codes and request correlation IDs.

### 22.1 API catalog

| Domain | Endpoint | Method |
| --- | --- | --- |
| Auth | `/auth/verification/start` | POST |
| Auth | `/auth/verification/status` | GET |
| Auth | `/auth/verification/complete` | POST |
| Auth | `/auth/register` | POST |
| Auth | `/auth/login` | POST |
| Auth | `/auth/logout` | POST |
| Auth | `/auth/sessions` | GET |
| Auth | `/auth/sessions/{id}` | DELETE |
| Auth | `/auth/recovery/start` | POST |
| Auth | `/auth/recovery/complete` | POST |
| Profile | `/users/me` | GET |
| Profile | `/profiles/me` | PATCH |
| Profile | `/profiles/{username}` | GET |
| Media | `/media/uploads` | POST |
| Media | `/media/uploads/{id}/complete` | POST |
| Gallery | `/profiles/me/photos` | GET, POST |
| Gallery | `/profiles/me/photos/{id}` | PATCH, DELETE |
| Gallery | `/profiles/me/photos/reorder` | POST |
| Home | `/feed` | GET |
| Home | `/feed/{id}/reactions` | POST, DELETE |
| Search | `/search` | GET |
| Social | `/friends` | GET |
| Social | `/friend-requests` | GET, POST |
| Social | `/friend-requests/{id}/accept` | POST |
| Social | `/friend-requests/{id}/decline` | POST |
| Social | `/friends/{id}` | DELETE |
| Social | `/blocks` | GET, POST |
| Social | `/blocks/{userId}` | DELETE |
| Discover | `/discover/users` | GET |
| Communities | `/communities` | GET, POST |
| Communities | `/communities/{id}/join` | POST |
| Communities | `/communities/{id}/posts` | GET, POST |
| Stories | `/stories` | GET, POST |
| Stories | `/stories/{id}` | GET, DELETE |
| Stories | `/stories/{id}/view` | POST |
| Stories | `/stories/{id}/reactions` | POST, DELETE |
| Stories | `/stories/archive` | GET |
| Chat | `/conversations` | GET, POST |
| Chat | `/conversations/{id}/messages` | GET, POST |
| Chat | `/messages/{id}` | PATCH, DELETE |
| Chat | `/messages/{id}/reactions` | POST, DELETE |
| Chat | `/conversations/{id}/read` | POST |
| Chat | `/message-requests` | GET, POST |
| Calls | `/calls` | POST |
| Calls | `/calls/{id}/accept` | POST |
| Calls | `/calls/{id}/end` | POST |
| Dating | `/dating/profile` | GET, PUT |
| Dating | `/dating/discover` | GET |
| Dating | `/dating/interactions` | POST |
| Dating | `/dating/matches` | GET |
| Dating | `/dating/matches/{id}/unmatch` | POST |
| Dating | `/dating/crushes` | GET, POST |
| Dating | `/dating/crushes/{id}` | DELETE |
| Dating | `/dating/compatibility` | GET, POST |
| Dating | `/dating/blind-date/queue` | POST, DELETE |
| Games | `/games` | GET |
| Games | `/game-rooms` | GET, POST |
| Games | `/game-rooms/{id}/join` | POST |
| Games | `/game-rooms/{id}/leave` | POST |
| Games | `/game-rooms/{id}/start` | POST |
| Games | `/matches/{id}/state` | GET |
| Games | `/matches/{id}/results` | GET |
| Games | `/matchmaking/tickets` | POST, DELETE |
| Rooms | `/social-rooms` | GET, POST |
| Rooms | `/social-rooms/{id}/join` | POST |
| Rooms | `/social-rooms/{id}/token` | POST |
| Rooms | `/social-rooms/{id}/roles` | PATCH |
| Rooms | `/social-rooms/{id}/ban` | POST |
| Battles | `/ratings` | GET |
| Battles | `/leaderboards` | GET |
| Tournaments | `/tournaments` | GET |
| Tournaments | `/tournaments/{id}/register` | POST |
| Tournaments | `/tournaments/{id}/bracket` | GET |
| Economy | `/wallet` | GET |
| Economy | `/wallet/transactions` | GET |
| Rewards | `/missions` | GET |
| Rewards | `/achievements` | GET |
| Store | `/store/products` | GET |
| Store | `/store/purchase` | POST |
| Commerce | `/orders` | GET, POST |
| Commerce | `/subscriptions` | GET, POST |
| Commerce | `/subscriptions/{id}/cancel` | POST |
| Notifications | `/notifications` | GET |
| Notifications | `/notifications/read` | POST |
| Settings | `/settings` | GET, PATCH |
| Privacy | `/privacy/export` | POST |
| Privacy | `/privacy/delete-account` | POST |
| Safety | `/reports` | POST |
| Support | `/support/tickets` | GET, POST |
| Support | `/support/tickets/{id}/messages` | GET, POST |

Admin endpoints live under a separate protected namespace with role-specific authorization.

Provider webhooks live under `/webhooks/{provider}` and use provider-specific signature validation instead of ordinary user authentication.

### 22.2 Example API contract

Create a game room:

```http
POST /api/v1/game-rooms
Content-Type: application/json
```

```json
{
  "gameId": "egyptian-trivia",
  "visibility": "private",
  "maxPlayers": 8,
  "allowGuests": true,
  "configuration": {
    "rounds": 10,
    "secondsPerQuestion": 15,
    "difficulty": "mixed",
    "language": "ar-EG"
  }
}
```

Example response:

```json
{
  "data": {
    "roomId": "019-example-room",
    "status": "LOBBY",
    "inviteCode": "K7P9X2",
    "stateVersion": 1
  },
  "requestId": "request-example-id"
}
```

IDs and invitation codes in these examples are placeholders, not actual generated credentials.

Standard errors use a consistent structure:

```json
{
  "error": {
    "code": "ROOM_FULL",
    "messageKey": "games.errors.roomFull"
  },
  "requestId": "request-example-id"
}
```

Localization happens through trusted message keys rather than exposing raw database or server exceptions.

## 23. Real-time event architecture

Lamma needs authenticated real-time connections for gameplay, chat, presence, rooms, calls, notifications and dating interactions.

### 23.1 Event catalog

| Event | Direction | Purpose |
| --- | --- | --- |
| `auth.verification.updated` | Server → client | Verification status |
| `presence.changed` | Server → client | Permitted online status |
| `chat.message.send` | Client → server | Submit message |
| `chat.message.created` | Server → client | Committed message |
| `chat.typing.start` | Client → server | Typing state |
| `chat.typing.stop` | Client → server | Clear typing state |
| `chat.receipt.updated` | Server → client | Read/delivery status |
| `call.incoming` | Server → client | Incoming call |
| `call.accepted` | Server → client | Accepted call |
| `call.ended` | Server → client | Call ended |
| `game.player.ready` | Client → server | Lobby readiness |
| `game.player.joined` | Server → client | New participant |
| `game.player.left` | Server → client | Participant departed |
| `game.round.started` | Server → client | Round information |
| `game.action.submit` | Client → server | Player action |
| `game.action.accepted` | Server → client | Validated action |
| `game.state.updated` | Server → client | Authorized state update |
| `game.round.ended` | Server → client | Round results |
| `game.finished` | Server → client | Final outcome |
| `game.reconnect` | Client → server | Request recovery |
| `friend.request.created` | Server → client | Incoming request |
| `friend.request.accepted` | Server → client | Friendship created |
| `dating.match.created` | Server → client | Mutual match |
| `room.role.changed` | Server → client | Participant permissions |
| `room.speaker.requested` | Server → client | Speaking request |
| `notification.created` | Server → client | New notification |
| `wallet.updated` | Server → client | Committed balance change |

### 23.2 Event structure

```typescript
interface EventEnvelope<T> {
  eventId: string;
  eventType: string;
  schemaVersion: number;
  occurredAt: string;
  correlationId: string;
  aggregateId: string;
  sequence?: number;
  payload: T;
}
```

Durable events are stored and recoverable. Typing indicators, live presence and noncritical reactions may use transient delivery.

Socket connections must authenticate on connection, revalidate relevant authorization on sensitive actions, and be disconnected when sessions are revoked.

### 23.3 Redis usage

Redis stores short-lived presence, rate-limit counters, matchmaking queues, room coordination, session caches, distributed broadcasts and BullMQ jobs.

Example namespace conventions:

```text
presence:user:{userId}
rate:auth:{subjectHash}
matchmaking:{gameId}:{region}
room:{roomId}:presence
match:{matchId}:snapshot
session:{sessionId}
cache:profile:{userId}:{version}
```

Sensitive credentials and private information must not be embedded in key names.

Use separate Redis resources for cache and durable operational queues where practical, because cache eviction should never remove critical queue jobs.

## 24. Media processing and storage architecture

Profile photos, galleries, stories, chat attachments and community media require one common media service.

```text
User requests upload authorization
              ↓
Backend checks quota and ownership
              ↓
Restricted upload URL issued
              ↓
File enters quarantine storage
              ↓
Validate type, size and dimensions
              ↓
Malware and content safety checks
              ↓
Strip metadata and transcode
              ↓
Generate thumbnails and variants
              ↓
Publish approved media
              ↓
Serve through authorized media access
```

### 24.1 Asset states

```text
UPLOAD_PENDING
      ↓
UPLOADED
      ↓
PROCESSING
      ├── REJECTED
      ├── REVIEW_REQUIRED
      └── READY
             ↓
          DELETED
```

Files remain inaccessible to other users until they are ready.

Content type must be detected from actual file contents rather than trusting filenames or client MIME declarations.

Image and video processors run in restricted environments with memory, CPU, file-size and execution-time limits.

### 24.2 Storage layout

```text
quarantine/{uploadId}
media/{assetId}/original
media/{assetId}/display.webp
media/{assetId}/thumbnail.webp
media/{assetId}/video.mp4
media/{assetId}/audio
```

Object keys are generated by the server. They do not expose phone numbers, usernames or original private filenames.

A media ID does not grant access by itself. The media authorization service evaluates ownership, audience rules, blocks, story expiration and conversation membership.

### 24.3 Background jobs

| Job | Responsibility |
| --- | --- |
| `media.validate` | Inspect uploaded file |
| `media.scan` | Safety and malware checks |
| `media.process-image` | Resize and normalize image |
| `media.process-video` | Compress and transcode video |
| `media.process-audio` | Normalize voice messages |
| `media.generate-thumbnail` | Generate previews |
| `media.delete` | Remove asset and variants |
| `stories.expire` | Update expired-story processing |
| `stories.purge` | Delete six-month-old content |
| `uploads.cleanup` | Remove abandoned uploads |
| `notifications.deliver` | Send permitted notifications |
| `rewards.apply` | Process eligible rewards |
| `payments.reconcile` | Reconcile payment records |
| `accounts.delete` | Execute approved erasure workflow |
| `analytics.aggregate` | Produce aggregate metrics |

Jobs use bounded retries, exponential backoff, timeouts, idempotency and a dead-letter handling process.

## 25. Security architecture

Security is a cross-platform requirement covering every module.

The target should be an independently reviewed security baseline aligned with OWASP ASVS Level 2, supplemented by stronger controls for administration, authentication, payments and sensitive personal data. OWASP ASVS defines testable application-security requirements.

### 25.1 Security controls

| Area | Control |
| --- | --- |
| HTTPS | TLS on every external endpoint |
| Cookies | Secure, HttpOnly and appropriate SameSite settings |
| CSRF | Origin checks and CSRF protection |
| XSS | Escaping, sanitization and Content Security Policy |
| SQL injection | Parameterized queries and validated input |
| Authorization | Object-level permission checks |
| Passwords | Argon2id and compromised-password screening |
| Sessions | Rotation, expiration and revocation |
| Webhooks | Signature checks and replay protection |
| Uploads | Quarantine, content inspection and size limits |
| API abuse | Rate limits, quotas and adaptive risk controls |
| Encryption | At-rest protection and controlled key management |
| Secrets | Secret manager; no credentials in Git |
| Administration | Strong MFA and least privilege |
| Dependencies | Version pinning and vulnerability scanning |
| Logs | Sensitive-data redaction |
| Network | Private database and cache networks |
| Backups | Encrypted, isolated and restoration-tested |
| Recovery | Documented incident and recovery procedures |

### 25.2 Proposed rate limits

These are starting configurations and require load testing and abuse tuning.

| Action | Initial limit |
| --- | --- |
| Password login | 5 failed attempts per account in 15 minutes, with adaptive controls |
| Verification starts | 3 per phone number per 15 minutes |
| Verification polling | Approximately once every 2 seconds |
| Friend requests | 20 per day for established users |
| New message requests | 5 per day initially |
| Story publishing | 20 items per rolling 24 hours |
| Gallery | 10 photos total |
| Room creation | 5 per hour |
| Dating likes | Configurable daily limit |
| Secret crushes | 5 active selections |
| General authenticated API | Endpoint-specific limits |

Rate limiting uses account, session, device and network signals as appropriate. It should not rely entirely on IP addresses, because many Egyptian mobile users may share carrier network addresses.

### 25.3 Sensitive-data classification

| Classification | Examples |
| --- | --- |
| Public | Approved public usernames, game descriptions |
| Restricted user data | Private gallery media, conversations |
| Sensitive | Phone, birth date, dating preferences |
| Highly restricted | Age-assurance information, moderation evidence |
| Security secrets | Signing keys, credentials, session secrets |
| Financial records | Orders, receipts and payment references |

Use field-level encryption where justified for sensitive identifiers, separate encryption keys, access logs and narrowly scoped internal permissions.

Do not collect precise GPS location, contact books, government identity documents or unnecessary personal attributes merely because they might become useful later.

## 26. Privacy, legal and data governance

Lamma handles information that can create significant personal and social risks, particularly dating preferences, private photographs and conversations.

Egypt's Personal Data Protection Law No. 151 of 2020 is supplemented by Executive Regulations issued under Decree No. 816 of 2025. Legal reviews identify requirements involving licensing, data-controller responsibilities, sensitive information and international transfers.

Because the platform is intended for Egypt, legal review must precede final cloud-region selection and third-party provider commitments.

### 26.1 Required legal preparation

| Document or review | Purpose |
| --- | --- |
| Terms of service | User/platform relationship |
| Privacy policy | Collection, processing and retention |
| Community guidelines | Prohibited behavior |
| Dating safety policy | Dating-specific protections |
| Age-assurance policy | Eligibility and verification |
| Cookie policy | Essential and optional tracking |
| Payment terms | Purchases and subscriptions |
| Refund policy | Refunds and disputes |
| Data-retention policy | Retention and deletion rules |
| Staff-access policy | Internal access restrictions |
| Provider agreements | Third-party data processing |
| Incident-response policy | Security and privacy incidents |
| IP policy | Copyright and user media |
| Regulatory review | Applicable licenses, permits and obligations |

### 26.2 Proposed retention schedule

| Data | Proposed retention |
| --- | --- |
| Verification challenge | Valid for 5 minutes |
| Challenge cleanup records | Short security-related retention |
| Active sessions | Until expiration or revocation |
| Profile photos | Until removed or account deletion |
| Gallery photos | Until removed or account deletion |
| Story public visibility | 24 hours |
| Story total retention | 6 months from publication |
| Private messages | Until applicable deletion under disclosed policy |
| Abandoned uploads | Approximately 24 hours |
| Operational logs | 30–90 days |
| Raw product analytics | Proposed 90 days |
| Security audit logs | Proposed 12 months |
| Moderation evidence | Purpose-specific, legally reviewed |
| Payment records | Applicable accounting/legal period |
| Rolling backups | Proposed maximum 35 days |

Except for the fixed story requirements, these are proposed retention defaults. They must be reconciled with Egyptian law, user expectations and documented business needs.

Deletion requests must propagate to derived media, search indexes, caches and scheduled jobs. Restoring an older backup must not resurrect accounts or content that were legitimately deleted.

---

# Part III — Running the complete platform

## 27. Local development on your laptop

The laptop will be the development environment for Lamma. It can run the website, backend, database, Redis, real-time server, game runtime and local workers.

A production-size user population should not depend on that laptop.

### 27.1 Required development tools

| Software | Purpose |
| --- | --- |
| Git | Source versioning |
| Node.js LTS | JavaScript/TypeScript runtime |
| pnpm | Workspace package manager |
| Docker Desktop or Docker Engine | Local infrastructure |
| VS Code or compatible editor | Development |
| Codex | AI-assisted coding |
| PostgreSQL client | Database inspection |
| API testing client | Endpoint development |
| Modern browser | UI and integration testing |
| FFmpeg | Media processing tests |

For Windows, WSL2 with a Linux development environment is a reasonable option.

### 27.2 Local service configuration

| Service | Proposed port |
| --- | --- |
| Website | 3000 |
| Admin dashboard | 3001 |
| Backend API | 4000 |
| Real-time gateway | 4001 |
| Game runtime | 4002 |
| PostgreSQL | 5432 |
| Redis | 6379 |
| Object storage API | 9000 |
| Object storage dashboard | 9001 |
| LiveKit signaling | 7880 |
| Local email preview | 8025 |

Database, Redis and storage administration ports must not be publicly exposed.

### 27.3 Environment configuration

```dotenv
NODE_ENV=development

WEB_URL=http://localhost:3000
ADMIN_URL=http://localhost:3001
API_URL=http://localhost:4000
REALTIME_URL=http://localhost:4001

DATABASE_URL=replace_with_local_database_url
REDIS_URL=replace_with_local_redis_url

SESSION_SECRET=replace_with_generated_secret
FIELD_ENCRYPTION_KEY=replace_with_secret_reference

STORAGE_ENDPOINT=http://localhost:9000
STORAGE_BUCKET=lamma-media
STORAGE_ACCESS_KEY=replace_me
STORAGE_SECRET_KEY=replace_me

VERIFICATION_PROVIDER=mock

WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_APP_SECRET=
WHATSAPP_WEBHOOK_VERIFY_TOKEN=

LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=

PAYMENT_PROVIDER=mock
PAYMENT_API_KEY=
PAYMENT_WEBHOOK_SECRET=

EMAIL_PROVIDER=local
```

This is a proposed `.env.example`, not usable production credentials.

A mock verification provider is appropriate only in local development and isolated testing. It must be impossible to enable it in production.

### 27.4 Development commands

After the repository, scripts and container definitions are created, developers should be able to run:

```bash
pnpm install

docker compose up -d

pnpm db:generate
pnpm db:migrate
pnpm db:seed

pnpm dev
```

For testing:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm test:e2e
```

For production build verification:

```bash
pnpm build
```

These are the intended project commands. They will not work until the actual repository has been implemented.

### 27.5 Laptop WhatsApp gateway

The gateway is an interchangeable integration service.

In development, an authorized verification event can reach the local backend through a secured webhook endpoint or controlled test infrastructure.

The gateway validates provider events and sends a verified internal authentication event to the Lamma API.

No operator needs to manually approve each account registration.

In production, move this service to approved hosted infrastructure. If Meta does not permit the integration because of Lamma's dating functionality, the authorized alternative phone-verification provider must be used instead.

## 28. Production infrastructure

### 28.1 Domain structure

Use a brand domain after confirming domain availability and ownership.

```text
lamma.example             Landing and web application
api.lamma.example         REST API
realtime.lamma.example    Socket gateway
admin.lamma.example       Restricted staff application
media.lamma.example       Authorized media delivery
rtc.lamma.example         Voice/video signaling
status.lamma.example      Service status page
```

These are illustrative domains, not registered addresses.

### 28.2 Environment separation

| Environment | Purpose |
| --- | --- |
| Development | Local feature implementation |
| CI | Automated testing |
| Staging | Production-like integration validation |
| Production | Live platform |

Each environment has independent credentials, databases, storage buckets and provider configuration.

Production personal information must not be copied into development or staging environments. Use synthetic or appropriately anonymized datasets.

### 28.3 Production deployment layout

```text
Public internet
      ↓
CDN · WAF · Load balancer
      ↓
Web and API application instances
      ├── Realtime and game nodes
      ├── Worker and media nodes
      ├── PostgreSQL primary and standby
      ├── Redis cache and queues
      ├── Private object storage
      └── LiveKit cluster

Monitoring · Backups · Incident response span all layers.
```

A full production deployment should have redundant critical application services rather than depending on a single virtual server.

### 28.4 Initial production sizing assumptions

| Component | Illustrative starting configuration |
| --- | --- |
| Web/API | 2 instances, each 4 vCPU / 8 GB RAM |
| Real-time/game runtime | 2 instances, each 4 vCPU / 8 GB RAM |
| Workers | Separate general and media-processing capacity |
| PostgreSQL | 4–8 vCPU, 16–32 GB RAM with appropriate standby |
| Redis | Managed or redundant deployment with measured memory capacity |
| Object storage | Elastic private storage |
| LiveKit | Multiple nodes sized against active media participants |
| Load balancer | HTTPS, WebSocket support and health checks |
| Monitoring | Dedicated metrics and log storage |

These are illustrative provisioning assumptions, not verified capacity guarantees. Actual requirements depend on concurrent players, media usage, database workloads and voice participation.

## 29. Capacity planning

Registered-user count alone is a poor measure of infrastructure demand. Lamma needs planning around concurrent users, active games, messages, media uploads, story retention and audio bandwidth.

### 29.1 Interactive capacity estimator

An illustrative production traffic plan with 20,000 daily active users, 15% peak concurrency, 30% of online users playing games, 10% in voice rooms or calls, four players per active game room and 25 messages per active user per day yields:

| Metric | Illustrative value |
| --- | ---: |
| Daily active users | 20,000 |
| Peak connected users | 3,000 |
| Concurrent game players | 900 |
| Active voice participants | 300 |
| Estimated active game rooms | 225 |
| Messages per day | 500,000 |

These are planning assumptions, not measured demand.

### 29.2 Storage estimator

The six-month story retention rule is especially important because it increases retained media volume considerably.

An illustrative model with six average gallery photos per user at 0.5 MB, five monthly stories per registered user at 3 MB, 10 MB of retained chat/community media per user and 0.2 MB per profile photo estimates:

| Media category | Estimated retained storage |
| --- | ---: |
| Profile photos | 20 GB |
| Gallery | 300 GB |
| Six months of stories | 9,000 GB |
| Chat and community media | 1,000 GB |
| **Total** | **10,320 GB** |

The estimate uses decimal GB and steady six-month story volume. It excludes backups, additional derivatives, logs and database storage.

## 30. Infrastructure operating costs

The complete platform will have ongoing costs even after development is finished.

The principal expenses are application servers, database infrastructure, media storage, CDN traffic, live voice/video bandwidth, verification messages, age assurance, moderation, monitoring and support.

An editable illustrative planning scenario in USD allocates budget across compute, database and Redis, storage and CDN, voice/video, verification and external APIs, moderation and support, and monitoring and other services. One example totals **$1,880 per month** or **$22,560 per year**.

This excludes initial software development, marketing, legal fees, taxes and unexpected usage growth. Staffing coverage must be priced separately against actual service requirements.

Do not treat these example figures as the budget for a 100,000-user platform. Actual usage assumptions, vendor quotations, infrastructure tests and staffing costs are required before setting the production operating budget.

## 31. Deployment and release pipeline

Every change to Lamma passes through an automated release process.

```text
Developer or Codex creates branch
               ↓
Code changes and tests
               ↓
Pull request
               ↓
Lint and TypeScript checks
               ↓
Unit and integration tests
               ↓
Security and dependency scans
               ↓
Build versioned container images
               ↓
Deploy to staging
               ↓
Browser and acceptance tests
               ↓
Authorized production approval
               ↓
Controlled production rollout
               ↓
Monitor errors and performance
```

Production deployments use immutable container images with traceable versions.

Database migrations use backward-compatible expansion and contraction where possible. Application rollback should not depend on reversing an unsafe destructive database migration.

### 31.1 Deployment strategies

| Strategy | Usage |
| --- | --- |
| Rolling deployment | Normal compatible changes |
| Canary deployment | Higher-risk features |
| Blue-green deployment | Major application releases |
| Feature flags | Controlled exposure |
| Emergency disable switch | Unsafe or failing modules |
| Rollback | Application regression recovery |

The target is the complete production version. Feature flags are for operational safety and release control, not a substitute for unfinished functionality.

## 32. Monitoring and operational management

### 32.1 Production dashboards

| Dashboard | Metrics |
| --- | --- |
| Platform health | Availability, requests, latency, errors |
| Authentication | Verification success, failure, provider delays |
| Games | Active matches, round failures, reconnect success |
| Messaging | Delivery acknowledgment and sequence gaps |
| Rooms | Connection quality, voice participants |
| Media | Upload success, processing queues, storage |
| Stories | Expiration and deletion backlog |
| Dating | Eligibility checks, matching errors, safety reports |
| Economy | Ledger discrepancies and reward failures |
| Payments | Payment success, refunds and reconciliation |
| Moderation | Open cases, priority and response times |
| Database | Queries, connections, replication lag |
| Infrastructure | CPU, RAM, disk and network usage |

Do not place raw private messages, verification codes, secrets or sensitive dating information in observability logs.

### 32.2 Service-level targets

| Metric | Proposed production target |
| --- | --- |
| Core platform availability | 99.9% monthly |
| Mobile page LCP | At most 2.5 seconds at p75 |
| Typical API response | Under 300 ms at p95 |
| Message acknowledgment | Under 500 ms at p95 |
| Socket reconnection and state recovery | Under 5 seconds in normal conditions |
| Guest join and warm-up answer | Under 30 seconds |
| Story audience expiration | At 24 hours |
| Story purge | Within defined six-month deletion deadline |
| Payment reconciliation | Within approved operational interval |
| Unauthorized data access | Zero tolerated |

These become meaningful only when measured under documented load, device, network and traffic assumptions.

## 33. Backup and disaster recovery

Production requires recovery from database failures, accidental deletion, deployment mistakes, provider outages and infrastructure loss.

### 33.1 Recovery plan

| Resource | Backup strategy |
| --- | --- |
| PostgreSQL | Point-in-time recovery and daily backups |
| Media storage | Controlled versioning and deletion policies |
| Infrastructure | Versioned infrastructure definitions |
| Configuration | Secure versioned configuration |
| Source code | Remote Git repository |
| Secrets | Managed secret recovery procedures |
| Critical game state | Durable snapshots/action history |
| Payment records | Durable ledger and provider reconciliation |

### 33.2 Recovery objectives

Proposed core database targets:

- **RPO:** No more than five minutes of data loss in the defined disaster scenario.
- **RTO:** Core service restoration within 60 minutes.
- Monthly restoration exercises.
- Quarterly broader disaster-recovery exercises.

These targets require infrastructure capable of meeting them and documented test evidence.

### 33.3 Failure scenarios

| Failure | Expected behavior |
| --- | --- |
| WhatsApp unavailable | Existing users can use phone/password; authorized recovery alternative |
| Redis unavailable | Degrade noncritical features; protect durable transactions |
| Database unavailable | Reject writes safely; recover or fail over |
| Socket disconnect | Reconnect and synchronize |
| Game-runtime failure | Recover from valid state or safely cancel affected match |
| LiveKit failure | Reconnect or terminate call with clear status |
| Storage unavailable | Retry uploads; preserve local pending state where appropriate |
| Payment-provider unavailable | Keep orders pending or failed without granting unverified items |
| Worker failure | Preserve jobs for retry |
| Moderation system unavailable | Restrict affected high-risk publication paths |
| Deployment regression | Roll back compatible application version |

The application must fail safely rather than granting access, rewards or permissions when a dependency becomes unavailable.

---

# Part IV — Product analytics and business operations

## 34. Analytics system

Lamma needs first-party product analytics, not just page-view tracking.

### 34.1 Core events

| Event | Purpose |
| --- | --- |
| `signup_started` | Registration funnel |
| `phone_verified` | Verification performance |
| `signup_completed` | Conversion |
| `profile_completed` | Onboarding |
| `invite_opened` | Referral attribution |
| `game_room_created` | Host activity |
| `game_joined` | Game participation |
| `warmup_answered` | Join experience |
| `game_completed` | Engagement |
| `challenge_shared` | Viral growth |
| `friend_request_accepted` | Social connection |
| `message_sent` | Messaging usage |
| `story_published` | Content creation |
| `room_joined` | Live social activity |
| `dating_opted_in` | Dating adoption |
| `mutual_match_created` | Dating outcomes |
| `purchase_completed` | Monetization |
| `report_submitted` | Safety |
| `account_deleted` | Account lifecycle |

Analytics should track events without storing message contents, secret crush targets or unnecessary sensitive data.

### 34.2 Management KPIs

| Category | Metric |
| --- | --- |
| Acquisition | New users and verified registrations |
| Activation | Users completing meaningful first interaction |
| Retention | D1, D7 and D30 return rates |
| Gaming | Completed games per active player |
| Virality | New participants and new hosts attributable to invitations |
| Social | Accepted friendships and active conversations |
| Stories | Creators, authorized viewers and interactions |
| Rooms | Participants and successful session duration |
| Dating | Reciprocal, consensual interactions |
| Revenue | Paying users, revenue and churn |
| Safety | Abuse prevalence, response time and appeal outcomes |
| Reliability | Availability and failed operations |

The main product metric should be meaningful social interactions rather than maximizing screen time.

A meaningful interaction might be a completed multiplayer game, accepted friendship, reciprocal conversation or voluntarily attended social room.

### 34.3 Example growth dashboard

Any monthly growth scenario shown in planning dashboards is illustrative, not a forecast. Actual growth must be measured from real acquisition and retention data.

## 35. Revenue model

Lamma has several potential revenue sources that should coexist without damaging the social experience.

| Revenue stream | Implementation |
| --- | --- |
| Lamma Plus | Monthly/annual membership |
| Cosmetics | Direct purchases |
| Purchased credits | Non-withdrawable platform currency |
| Game packs | Premium content entitlement |
| Profile boosts | Disclosed, eligibility-respecting visibility |
| Gifts | Cosmetic items |
| Sponsorships | Branded games and community events |
| Advertising | Clearly labeled, frequency-capped |
| Sponsored tournaments | Non-wagering approved events |

Advertising must not target sensitive dating information or private conversation contents. Users should be able to distinguish sponsored placement from ordinary recommendations.

### 35.1 Interactive revenue planner

An illustrative monthly revenue scenario can model monthly active users, a 4% Plus conversion rate, monthly Plus price in EGP, a 2% store-purchaser rate, average monthly store spend per buyer and sponsorship revenue.

One hypothetical output is **290,000 EGP gross monthly revenue**, comprising 200,000 EGP in subscriptions, 80,000 EGP in store purchases and 10,000 EGP in sponsorships.

This excludes VAT, fees, refunds, discounts, churn, development and operating costs. Revenue is not profit.

---

# Part V — Complete implementation and quality assurance

## 36. Engineering work packages

There is no MVP restriction here. Every specified module belongs to the full project.

However, engineering still needs an implementation order so that dependent features are not built against missing foundations.

| Work package | Deliverables |
| --- | --- |
| WP01 | Product contracts, design system, repository, architecture |
| WP02 | Authentication, accounts, sessions, permissions |
| WP03 | Profile editing, media processing, galleries |
| WP04 | Friendships, blocks, discovery, search |
| WP05 | Realtime gateway, presence, durable events |
| WP06 | Complete shared game engine |
| WP07 | All 20 game modules and approved content |
| WP08 | Direct/group chats, attachments and message requests |
| WP09 | Stories, archives, interactions and retention |
| WP10 | Home feed, recommendations and activity |
| WP11 | Communities and community content |
| WP12 | Dating, crushes, matching and age assurance |
| WP13 | Live rooms, voice/video and call management |
| WP14 | Battles, rankings and tournaments |
| WP15 | XP, achievements, wallets and store |
| WP16 | Payments, purchases and subscriptions |
| WP17 | Notifications, preferences and support |
| WP18 | Admin dashboard and operational controls |
| WP19 | Safety, moderation and privacy workflows |
| WP20 | Infrastructure, monitoring and disaster recovery |
| WP21 | Security testing, performance and accessibility |
| WP22 | Final integration and production acceptance |

Security, safety, tests and documentation are developed alongside every work package rather than left entirely until the end.

### 36.1 Development dependency diagram

The simplified dependency order starts with product contracts, design system, repository and architecture; establishes identity, permissions, database, media and realtime foundations; then builds social, game, messaging, stories, home, communities, dating, calls, competition and commerce capabilities; and ends with full administration, hardening and production acceptance. Moderation, security, testing and operational readiness span the entire process.

## 37. Developing Lamma with Codex and AI agents

A project of this size should not be built through one giant coding prompt.

The correct approach is one shared repository, one architecture, one set of contracts and multiple narrowly scoped engineering assignments.

### 37.1 AI development roles

| Role | Responsibility |
| --- | --- |
| Lead architect | Architecture and dependency decisions |
| Product engineer | Requirements and acceptance criteria |
| UI/UX engineer | Design system and user journeys |
| Frontend engineer | Screens and responsive interactions |
| Backend engineer | APIs and domain logic |
| Database engineer | Schema, migrations and indexes |
| Game engineer | Shared game engine |
| Game-module developer | Individual game implementations |
| Realtime engineer | Sockets, presence and recovery |
| Media engineer | Photo, video and voice processing |
| Security reviewer | Authentication and authorization |
| QA engineer | Automated and adversarial tests |
| DevOps engineer | Deployment and monitoring |
| Integration reviewer | Cross-module consistency |

### 37.2 Repository documents

Before assigning implementation tasks, the repository should contain:

| File | Purpose |
| --- | --- |
| `AGENTS.md` | Global coding-agent instructions |
| `PRODUCT_SPEC.md` | Full product requirements |
| `ARCHITECTURE.md` | System boundaries and technical decisions |
| `DATABASE.md` | Entity relationships and invariants |
| `API_SPEC.yaml` | OpenAPI contracts |
| `EVENTS.md` | Realtime and domain-event contracts |
| `DESIGN_SYSTEM.md` | Visual and interaction standards |
| `GAME_ENGINE.md` | Game-module interface |
| `SECURITY.md` | Security requirements |
| `PRIVACY.md` | Data and retention rules |
| `TESTING.md` | Test standards |
| `DEPLOYMENT.md` | Running and releasing |
| `IMPLEMENTATION_STATUS.md` | Verified implementation progress |

Each coding agent reads the relevant contracts before making changes.

Agents working in parallel use isolated branches or Git worktrees. Changes to shared contracts, schemas and migration ordering require coordinated review.

### 37.3 Master Codex instruction

The following can serve as the foundation for the repository's `AGENTS.md`.

```markdown
# LAMMA — Engineering Agent Instructions

You are working on LAMMA, a complete Egyptian-first production social entertainment platform.

## Product scope

Implement the full platform, including authentication, profiles, galleries, stories, friendships, discovery, communities, messaging, calls, games, dating, secret crushes, social rooms, battles, tournaments, rewards, store, payments, subscriptions, notifications, settings, support, moderation and administration.

Do not reinterpret the project as an MVP. Do not silently remove required features.

## Mandatory product rules

- New accounts require approved phone verification. WhatsApp is the requested primary provider, subject to provider approval.
- Existing users can authenticate with verified phone number and password.
- Users can edit their profiles.
- Users have one primary profile photo and a maximum of ten gallery photos.
- Stories remain visible to their permitted audience for 24 hours.
- Stories are retained for no more than six months from publication under the approved retention policy, subject to disclosed lawful exceptions.
- Dating requires explicit opt-in and appropriate adult age assurance.
- Secret crushes remain private unless mutual.
- Account blocking and permissions must be enforced across all applicable modules.
- Game states, scores, ratings and reward balances are server-authoritative.

## Engineering rules

Use the repository's agreed TypeScript stack and shared packages. Read the architecture, product specification, API contracts and database documentation before implementation.

Do not invent conflicting API contracts. Coordinate database migrations and shared-interface changes.

Never place production secrets in source code. Never expose private data in logs. Never use mock authentication, fake payments or disabled authorization in production.

Implement idempotency for critical operations, recoverable real-time state, server-side permissions, appropriate rate limits and transactional data integrity.

Every user-facing screen must include loading, empty, error, offline and success states as applicable. Support Arabic RTL, English, responsive layouts and accessible interaction.

## Required workflow

1. Inspect the existing repository.
2. Identify the assigned work package and dependencies.
3. Define implementation and acceptance criteria.
4. Implement the required functionality.
5. Add database migrations when necessary.
6. Implement automated tests.
7. Run lint, type checks, tests and build verification.
8. Review security and privacy implications.
9. Update documentation and implementation status.
10. Report changed files, completed tests, known defects and remaining blockers.

A feature is not complete merely because a screen exists. It must be connected to authorized backend operations, persist valid data, handle errors, pass applicable tests and integrate with dependent modules.

Do not claim a test passed unless it actually executed successfully. Do not claim production readiness while unresolved critical defects or external approval requirements remain.
```

This instruction should accompany detailed per-module specifications, not replace them.

## 38. Testing strategy

### 38.1 Test levels

| Test type | Scope |
| --- | --- |
| Unit | Scoring, state transitions, validation, permissions |
| Integration | Database, queues, storage, provider adapters |
| Contract | REST and event schema compatibility |
| End-to-end | Real browser user journeys |
| Security | Authorization, abuse and vulnerability tests |
| Concurrency | Simultaneous conflicting operations |
| Load | Realistic traffic and game workloads |
| Accessibility | Keyboard, screen reader and visual contrast |
| Localization | Arabic RTL and mixed-language content |
| Recovery | Reconnects, backups and dependency failures |
| Visual regression | Consistent layouts across changes |
| Payment sandbox | Successful and failed payment scenarios |
| Media testing | Invalid files and processing failures |

### 38.2 Critical production acceptance tests

| Module | Required test |
| --- | --- |
| Authentication | Expired and replayed codes rejected |
| Authentication | Wrong sender cannot authenticate a challenge |
| Sessions | Revoked sessions lose access |
| Profiles | Users cannot edit another person's profile |
| Gallery | Simultaneous uploads cannot exceed 10 photos |
| Gallery | Deleted/private images cannot be fetched improperly |
| Stories | Public audience access ends at 24 hours |
| Stories | Six-month purge removes associated stored media |
| Chats | Retry does not duplicate messages |
| Chats | Removed members cannot access future messages |
| Chats | Offline recipients recover missed messages |
| Friendships | Duplicate relationships cannot be created |
| Blocking | Blocked users cannot initiate prohibited contact |
| Dating | Ineligible users cannot enter dating discovery |
| Crushes | Unreciprocated selections remain private |
| Matching | Concurrent likes create exactly one match |
| Games | Hidden answers and roles are not exposed |
| Games | Duplicate or expired actions are rejected |
| Games | Disconnect recovery preserves authoritative state |
| Battles | A result modifies skill rating only once |
| Rooms | Banned participants cannot reuse access tokens |
| Calls | Camera and microphone remain consent-controlled |
| Wallet | Concurrent purchases cannot overspend balance |
| Rewards | Replayed result events cannot duplicate coins |
| Payments | Fake checkout redirects cannot grant purchases |
| Payments | Duplicate webhooks remain idempotent |
| Admin | Staff cannot exceed assigned permissions |
| Moderation | Enforcement and appeals remain auditable |
| Privacy | Account erasure covers derived data |
| Backups | Restoration meets agreed recovery targets |

### 38.3 Supported browser and device matrix

Test modern Chrome, Safari, Firefox, Edge and Samsung Internet where applicable.

Coverage must include Android, iPhone, Windows and macOS. Browser-specific restrictions on background execution, push notifications, microphone access, screen sharing and PWA installation must be handled explicitly.

Low-memory devices, slower mobile connections, intermittent connectivity and Arabic keyboards are particularly important for Lamma's Egyptian audience.

## 39. Full production launch checklist

### Product & UX

- [ ] All 15 major modules implemented
- [ ] All 20 games playable and tested
- [ ] Arabic/English localization complete
- [ ] Responsive mobile and desktop UX
- [ ] Accessibility acceptance completed

### Accounts & social

- [ ] Approved phone-verification provider operational
- [ ] Secure sessions and account recovery
- [ ] Profile and ten-photo enforcement
- [ ] Chat and reconnect recovery
- [ ] Story 24-hour expiration and six-month purge

### Dating & safety

- [ ] Adult eligibility and age assurance operational
- [ ] Mutual-consent matching and private crushes tested
- [ ] Blocking and reporting enforced globally
- [ ] Trained moderation and support staff available
- [ ] Appeal and emergency workflows tested

### Technical production

- [ ] Production infrastructure deployed
- [ ] Load testing passed
- [ ] Database backups and restoration tested
- [ ] Monitoring and alerting operational
- [ ] Security review and penetration test completed

### Commercial & legal

- [ ] Egyptian privacy and legal review completed
- [ ] Telecom/provider requirements resolved
- [ ] Payment-provider approval completed
- [ ] Terms, privacy and retention policies published
- [ ] Licensed game and media content approved

Mark items only after verifying the corresponding work. This checklist is not a substitute for detailed production acceptance testing.

## 40. Development scope and resource requirements

This is a substantial software platform, comparable in architectural complexity to several interconnected consumer applications.

The complete implementation involves frontend engineering, multiplayer games, distributed real-time systems, sensitive personal data, financial transaction processing, moderation and production operations.

For a professionally engineered full production version, the following is a reasonable illustrative effort breakdown.

| Area | Relative engineering workload |
| --- | ---: |
| Platform foundation and identity | 12% |
| Social network and profiles | 12% |
| Game engine and 20 games | 20% |
| Chat and real-time communication | 12% |
| Dating and matching | 9% |
| Voice rooms and calls | 8% |
| Battles and tournaments | 6% |
| Economy and payments | 6% |
| Admin and moderation | 7% |
| Infrastructure and hardening | 8% |

These are illustrative relative workloads, not measured development estimates.

AI coding agents can substantially accelerate scaffolding, implementation, testing and documentation. They cannot eliminate the need for architectural integration, real-user testing, security review, content licensing, provider approvals and ongoing moderation.

The development budget and delivery schedule cannot be reliably finalized before inspecting the existing repository, available infrastructure, implementation progress and actual engineering resources.

## 41. Consolidated full production scope

| Measure | Scope |
| --- | ---: |
| Major product modules | 15 |
| Proposed production games | 20 |
| Primary languages | 2 |
| Gallery photos per user | 10 |
| Story visibility | 24 hours |
| Story retention | 6 months |
| Unified account ecosystems | 1 |
| Engineering work packages | 22 |

## 42. Decisions and remaining production blockers

Confirmed requirements are WhatsApp-first signup, WhatsApp or phone/password login for existing users, editable user profiles, one profile photo, ten gallery photos, 24-hour story visibility and six-month retention.

The additional decisions in this specification—including the 20-game catalog, platform-wide 18+ recommendation, technology stack, virtual economy, moderation policies, media limits, ranking rules and infrastructure—are proposed production design decisions.

| Blocker | Required resolution |
| --- | --- |
| WhatsApp policy | Obtain approval for Lamma's actual use case or authorize an alternative verification provider |
| Egyptian data protection | Confirm licensing, processing and cross-border transfer obligations |
| Voice/video | Validate telecom requirements and real network accessibility |
| Age assurance | Select a privacy-preserving, legally appropriate verification method |
| Payments | Merchant approval and commercial/legal review |
| Game content | Prepare and approve question banks, artwork and media rights |
| Moderation | Establish trained operational staff and coverage |
| Infrastructure | Confirm traffic assumptions through load tests |
| Development | Implement and integrate the actual repository |
| Security | Independent review before unrestricted public operation |

This is a comprehensive production-level product and architecture specification, not the completed source code. Exact database DDL, exhaustive OpenAPI schemas, individual screen acceptance criteria, final game content, infrastructure configuration and tested implementation remain engineering deliverables.

## The complete Lamma experience

A user discovers Lamma through a friend's invitation, verifies their phone, creates an account, uploads photos and starts playing.

They meet people through games, add friends, join communities, create group chats and participate in voice rooms. Their achievements become interactive stories. Their friends challenge them to battles. They earn XP, climb rankings and unlock cosmetics.

If they choose to participate in dating, they can discover eligible people, play compatibility games, select secret crushes and form mutual connections.

All of this happens through the same account, the same social network and the same application.

Lamma is not simply a gaming platform, messaging application or dating website. It is an Egyptian social entertainment ecosystem.

> لَمّة — كل صحابك، كل ألعابك، وكل حكاياتك، في مكان واحد.
