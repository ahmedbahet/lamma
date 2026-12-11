# Realtime transport and authorization

- Use WebSocket-only Socket.IO with an explicit web origin and the existing HttpOnly session cookie.
- The gateway derives each private room from the authenticated user. It accepts no client room names.
- Recheck local sessions in one PostgreSQL batch per second. Fail closed on errors or a 2.5-second timeout.
- Cache Redis powers the Socket.IO adapter. Queue Redis remains separate.
- Serialize sequence allocation per recipient on the user row. Keep the committed envelope for replays.
- Publish before acknowledging the outbox. Retries reuse a sequence, and clients drop duplicates.
- Only explicitly allowlisted events with the recipient as aggregate ID reach private rooms.
- Presence uses 30-second Redis leases per socket. Online visibility defaults to private, as in profiles.
