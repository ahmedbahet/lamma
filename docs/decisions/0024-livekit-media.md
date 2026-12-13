# P14 LiveKit media access

- Join tokens last 90 seconds and carry one room and one participant identity.
- Listeners subscribe only. Voice-room speakers can publish microphones. Video calls can also publish cameras.
- Room moderation uses an explicit revocation cutoff on self-hosted LiveKit with a durable Redis partition.
- The API provisions media rooms explicitly so a cached token cannot recreate a closed room.
- LiveKit remote unmute is disabled. Clients activate local devices after explicit user input.
- The receiver verifies the original signed webhook bytes and records only the provider event ID for deduplication.
- Loopback Compose uses LiveKit's published development fixtures. Production room and call flags remain off pending review.
- Room admission reserves up to 100 listener and 12 speaker seats in PostgreSQL. Scheduled rooms require registration before entry.
- University mode uses community eligibility until a separate university verification model exists. Speed dating requires the P18 eligibility and review flow.
- Room Play opens a private Egyptian Trivia lobby and shares a room-scoped invitation.
