## 22. REST API specification

Use versioned REST endpoints under `/api/v1`.

All APIs use validated request schemas, consistent responses, documented authorization, cursor pagination, standardized error codes and request correlation IDs.

### 22.1 API catalog

| Domain | Endpoint | Method |
| --- | --- | --- |
| Auth | `/auth/verification/start` | POST |
| Auth | `/auth/verification/status` | GET |
| Auth | `/auth/verification/complete` | POST |
| Auth | `/auth/register` | POST |
| Auth | `/auth/login` | POST |
| Auth | `/auth/logout` | POST |
| Auth | `/auth/sessions` | GET |
| Auth | `/auth/sessions/{id}` | DELETE |
| Auth | `/auth/recovery/start` | POST |
| Auth | `/auth/recovery/complete` | POST |
| Profile | `/users/me` | GET |
| Profile | `/profiles/me` | PATCH |
| Profile | `/profiles/{username}` | GET |
| Media | `/media/uploads` | POST |
| Media | `/media/uploads/{id}/complete` | POST |
| Gallery | `/profiles/me/photos` | GET, POST |
| Gallery | `/profiles/me/photos/{id}` | PATCH, DELETE |
| Gallery | `/profiles/me/photos/reorder` | POST |
| Home | `/feed` | GET |
| Home | `/feed/{id}/reactions` | POST, DELETE |
| Search | `/search` | GET |
| Social | `/friends` | GET |
| Social | `/friend-requests` | GET, POST |
| Social | `/friend-requests/{id}/accept` | POST |
| Social | `/friend-requests/{id}/decline` | POST |
| Social | `/friends/{id}` | DELETE |
| Social | `/blocks` | GET, POST |
| Social | `/blocks/{userId}` | DELETE |
| Discover | `/discover/users` | GET |
| Communities | `/communities` | GET, POST |
| Communities | `/communities/{id}/join` | POST |
| Communities | `/communities/{id}/posts` | GET, POST |
| Stories | `/stories` | GET, POST |
| Stories | `/stories/{id}` | GET, DELETE |
| Stories | `/stories/{id}/view` | POST |
| Stories | `/stories/{id}/reactions` | POST, DELETE |
| Stories | `/stories/archive` | GET |
| Chat | `/conversations` | GET, POST |
| Chat | `/conversations/{id}/messages` | GET, POST |
| Chat | `/messages/{id}` | PATCH, DELETE |
| Chat | `/messages/{id}/reactions` | POST, DELETE |
| Chat | `/conversations/{id}/read` | POST |
| Chat | `/message-requests` | GET, POST |
| Calls | `/calls` | POST |
| Calls | `/calls/{id}/accept` | POST |
| Calls | `/calls/{id}/end` | POST |
| Dating | `/dating/profile` | GET, PUT |
| Dating | `/dating/discover` | GET |
| Dating | `/dating/interactions` | POST |
| Dating | `/dating/matches` | GET |
| Dating | `/dating/matches/{id}/unmatch` | POST |
| Dating | `/dating/crushes` | GET, POST |
| Dating | `/dating/crushes/{id}` | DELETE |
| Dating | `/dating/compatibility` | GET, POST |
| Dating | `/dating/blind-date/queue` | POST, DELETE |
| Games | `/games` | GET |
| Games | `/game-rooms` | GET, POST |
| Games | `/game-rooms/{id}/join` | POST |
| Games | `/game-rooms/{id}/leave` | POST |
| Games | `/game-rooms/{id}/start` | POST |
| Games | `/matches/{id}/state` | GET |
| Games | `/matches/{id}/results` | GET |
| Games | `/matchmaking/tickets` | POST, DELETE |
| Rooms | `/social-rooms` | GET, POST |
| Rooms | `/social-rooms/{id}/join` | POST |
| Rooms | `/social-rooms/{id}/token` | POST |
| Rooms | `/social-rooms/{id}/roles` | PATCH |
| Rooms | `/social-rooms/{id}/ban` | POST |
| Battles | `/ratings` | GET |
| Battles | `/leaderboards` | GET |
| Tournaments | `/tournaments` | GET |
| Tournaments | `/tournaments/{id}/register` | POST |
| Tournaments | `/tournaments/{id}/bracket` | GET |
| Economy | `/wallet` | GET |
| Economy | `/wallet/transactions` | GET |
| Rewards | `/missions` | GET |
| Rewards | `/achievements` | GET |
| Store | `/store/products` | GET |
| Store | `/store/purchase` | POST |
| Commerce | `/orders` | GET, POST |
| Commerce | `/subscriptions` | GET, POST |
| Commerce | `/subscriptions/{id}/cancel` | POST |
| Notifications | `/notifications` | GET |
| Notifications | `/notifications/read` | POST |
| Settings | `/settings` | GET, PATCH |
| Privacy | `/privacy/export` | POST |
| Privacy | `/privacy/delete-account` | POST |
| Safety | `/reports` | POST |
| Support | `/support/tickets` | GET, POST |
| Support | `/support/tickets/{id}/messages` | GET, POST |

Admin endpoints live under a separate protected namespace with role-specific authorization.

Provider webhooks live under `/webhooks/{provider}` and use provider-specific signature validation instead of ordinary user authentication.

### 22.2 Example API contract

Create a game room:

```http
POST /api/v1/game-rooms
Content-Type: application/json
```

```json
{
  "gameId": "egyptian-trivia",
  "visibility": "private",
  "maxPlayers": 8,
  "allowGuests": true,
  "configuration": {
    "rounds": 10,
    "secondsPerQuestion": 15,
    "difficulty": "mixed",
    "language": "ar-EG"
  }
}
```

Example response:

```json
{
  "data": {
    "roomId": "019-example-room",
    "status": "LOBBY",
    "inviteCode": "K7P9X2",
    "stateVersion": 1
  },
  "requestId": "request-example-id"
}
```

IDs and invitation codes in these examples are placeholders, not actual generated credentials.

Standard errors use a consistent structure:

```json
{
  "error": {
    "code": "ROOM_FULL",
    "messageKey": "games.errors.roomFull"
  },
  "requestId": "request-example-id"
}
```

Localization happens through trusted message keys rather than exposing raw database or server exceptions.

