# P20 — Admin control center
Model: GPT-6.1 Terra · Effort: medium
Prerequisites: P19
Spec: 17
Skills: lamma-ui-screen, lamma-backend-module

## Steps
1. `apps/admin` auth: separate staff accounts, mandatory MFA (TOTP + passkey), short privileged sessions, role matrix from §17.2 in `packages/permissions`.
2. Admin API namespace with role-specific guards; every privileged action written to `audit_logs`.
3. Sections: overview, users, moderation queue and case view, games and versions, question manager (import, translate, approve `pending_review` content), communities, rooms (emergency end), dating safety, tournaments, economy (catalog, reward rules, reconciliation), payments (orders, refunds), subscriptions, campaigns and featured content, support, analytics, infrastructure health, auth provider health, configuration, feature flags, audit log viewer, staff management.
4. Dual approval for bulk exports, large wallet adjustments and privilege changes.
5. Analytics dashboards from §34.2 using aggregated tables.

## Acceptance
- Each role can reach only its permitted sections and endpoints (matrix test).
- No admin screen shows private message content.
