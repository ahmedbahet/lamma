# Privacy request storage

An account can queue one private export snapshot at a time. The worker claims the request and commits the snapshot in one transaction.
The versioned JSON snapshot contains account-owned profile, identity, settings and acceptance data. Development requests expire after ten minutes and are bound to the session that reauthenticated. Production keeps the original 24-hour account-only snapshot.
Development downloads project currently visible authored content at download time. They use local conversation numbers and owner-bound media links that expire within two minutes or at the grant deadline, whichever comes first. No shared plaintext or media copies are persisted.
The download uses the existing authenticated API with private no-store responses. The worker clears expired snapshots.
Deletion intake uses password reauthentication and the existing account and live-access boundaries.
Development erasure is due six UTC calendar months after confirmation. Existing shorter expirations still apply.
An active administrator with recent MFA can move the deadline forward. The request and audit log record the action.
The erasure worker waits for any active media processing and signed upload grants for that account before removing the corresponding objects.
Production deletion intake and final erasure require the approved disposition rules for shared content, evidence, payment records and backups.
