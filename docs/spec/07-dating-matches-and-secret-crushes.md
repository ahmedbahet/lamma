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

