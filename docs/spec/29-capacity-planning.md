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

