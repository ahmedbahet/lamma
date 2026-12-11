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

