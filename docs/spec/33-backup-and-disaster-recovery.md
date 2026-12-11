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

