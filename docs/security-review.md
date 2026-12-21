# P21 defensive review
The §25.1 pass is a configuration review. Independent ASVS review and operational approvals remain open.

- Web and admin use per-request script nonces and restrictive frame, form, base and referrer policies. The lean guest handler supplies its own CSP. Keep TLS termination and the admin allowlist at the edge.
- SessionService checks the allowed origin and session-bound CSRF for writes, rotates credentials and uses host-only HttpOnly Lax cookies with Secure in production. Staff use Strict, a production host prefix, short sessions, origin validation and MFA.
- Preserve parameterized Prisma queries, Zod request checks, resource policy checks, Argon2id, account/device quotas and signed replay-checked webhook adapters. Password range checks require explicit enablement. Unapproved uploads remain quarantined.
- Keep data services private. Restrict key access to service roles and record key access at the secret manager. See decision 0041. Do not log payloads or database exceptions containing parameters.
- CI scans the pinned dependency tree and Git history. On a real finding, stop promotion, restrict access, revoke and rotate with the owner, audit use and verify remediation before resuming.
- Keep provider and safety gates closed until the external approvals in STATUS are recorded. Recovery and rollout need isolated drills before go-live.
