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

