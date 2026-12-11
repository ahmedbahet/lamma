## 23. Real-time event architecture

Lamma needs authenticated real-time connections for gameplay, chat, presence, rooms, calls, notifications and dating interactions.

### 23.1 Event catalog

| Event | Direction | Purpose |
| --- | --- | --- |
| `auth.verification.updated` | Server → client | Verification status |
| `presence.changed` | Server → client | Permitted online status |
| `chat.message.send` | Client → server | Submit message |
| `chat.message.created` | Server → client | Committed message |
| `chat.typing.start` | Client → server | Typing state |
| `chat.typing.stop` | Client → server | Clear typing state |
| `chat.receipt.updated` | Server → client | Read/delivery status |
| `call.incoming` | Server → client | Incoming call |
| `call.accepted` | Server → client | Accepted call |
| `call.ended` | Server → client | Call ended |
| `game.player.ready` | Client → server | Lobby readiness |
| `game.player.joined` | Server → client | New participant |
| `game.player.left` | Server → client | Participant departed |
| `game.round.started` | Server → client | Round information |
| `game.action.submit` | Client → server | Player action |
| `game.action.accepted` | Server → client | Validated action |
| `game.state.updated` | Server → client | Authorized state update |
| `game.round.ended` | Server → client | Round results |
| `game.finished` | Server → client | Final outcome |
| `game.reconnect` | Client → server | Request recovery |
| `friend.request.created` | Server → client | Incoming request |
| `friend.request.accepted` | Server → client | Friendship created |
| `dating.match.created` | Server → client | Mutual match |
| `room.role.changed` | Server → client | Participant permissions |
| `room.speaker.requested` | Server → client | Speaking request |
| `notification.created` | Server → client | New notification |
| `wallet.updated` | Server → client | Committed balance change |

### 23.2 Event structure

```typescript
interface EventEnvelope<T> {
  eventId: string;
  eventType: string;
  schemaVersion: number;
  occurredAt: string;
  correlationId: string;
  aggregateId: string;
  sequence?: number;
  payload: T;
}
```

Durable events are stored and recoverable. Typing indicators, live presence and noncritical reactions may use transient delivery.

Socket connections must authenticate on connection, revalidate relevant authorization on sensitive actions, and be disconnected when sessions are revoked.

### 23.3 Redis usage

Redis stores short-lived presence, rate-limit counters, matchmaking queues, room coordination, session caches, distributed broadcasts and BullMQ jobs.

Example namespace conventions:

```text
presence:user:{userId}
rate:auth:{subjectHash}
matchmaking:{gameId}:{region}
room:{roomId}:presence
match:{matchId}:snapshot
session:{sessionId}
cache:profile:{userId}:{version}
```

Sensitive credentials and private information must not be embedded in key names.

Use separate Redis resources for cache and durable operational queues where practical, because cache eviction should never remove critical queue jobs.

