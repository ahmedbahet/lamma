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

