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

