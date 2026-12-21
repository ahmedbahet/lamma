# Development deletion replay

The supported unit is a same-lineage logical snapshot of PostgreSQL public data and matching media. Keep the owner-only `privacy_guard` schema outside the snapshot. Its IDs and timestamps are restricted personal data.
The register advances with confirmation, audited expedition and completion in the same transaction. The public snapshot carries a lineage and revision marker only.
Use a disposable loopback database named `lamma_p19_restore_<12 lowercase hex digits>` or `lamma_p19_privacy_<12 lowercase hex digits>`, mock providers and isolated local storage and Redis. Keep other services stopped and all ingress closed.
Run `pnpm --filter @lamma/worker privacy-restore seal` before loading any older public data or media. The command requires exclusive access and commits a checksum of the protected register.
Restore only the matching public snapshot and media. Never replace the protected schema, reset its gate or load a whole-cluster backup over it.
Run `pnpm --filter @lamma/worker privacy-restore reconcile`. It reapplies restrictions, deadlines and audit records, drains due erasures and verifies the restored state before opening the application database gate.
If either command fails, keep the environment isolated. Missing accounts, mismatched lineage, damaged register data and unsafe media states require offline resolution.
This does not approve production restore, erasure or financial retention policy.
