# Messaging core

- PostgreSQL owns message order, membership and idempotency. Persistent sequence numbers are never reused.
- Message text uses authenticated AES-256-GCM with conversation, sender and client IDs bound to the ciphertext.
- Production requires a stable 32-byte base64url `MESSAGING_ENCRYPTION_KEY` managed separately from database and session credentials. Development derives its key from mock session configuration.
- Socket and notification events only prompt an authenticated refresh or display a generic notification. They carry no message text.
- Members can see messages sent since their latest admission. Removal ends history access. Owners and admins can add accepted friends. Only owners can change administrator roles or remove administrators.
- A non-friend may send a single 500-character request, up to ten new recipients per day. Decline and report close the request for both accounts.
- Read sharing starts off per conversation. Deleting for everyone is available to the author and removes ciphertext while preserving sequence.
- Group avatars use the existing upload and review pipeline. Signed links are checked against current membership and blocks on every use.
