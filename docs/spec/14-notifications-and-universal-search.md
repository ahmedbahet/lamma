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

