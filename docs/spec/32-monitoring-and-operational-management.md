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

