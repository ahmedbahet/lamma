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

