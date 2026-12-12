# Chat media and history

- A chat upload belongs to one conversation and can be attached by its owner once. Unattached uploads expire after one day.
- Production keeps new chat media in review until the scanning and moderation providers are approved.
- Media links are viewer-bound and each fetch checks membership, blocks, joined sequence and message visibility.
- The browser captures bounded mono PCM through Web Audio so voice notes use the same normalization path across browsers.
- Private game invitations use the host’s revocable room grant and reveal no bearer code in chat.
- Forwarding copies the sender’s own text into an established conversation and carries no source identifiers or private media.
- Conversation search uses PostgreSQL full text on bounded, authorized batches with Arabic normalization. It stores no plaintext search index or query history.
