# P01 — Authentication and accounts
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P00
Spec: 03; 25 §25.1–25.2; 26 §26.2 (verification and session rows only)
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. Models: `users`, `auth_identities`, `password_credentials`, `verification_challenges`, `sessions`, `passkeys` (table only), `consent_records`, `security_events`, `webhook_receipts`, and the registration fields of `user_profiles` (username, display_name, private_name, birth_date).
2. `VerificationProvider` interface in `auth-gateway` with: `MockProvider` (dev/test only, refuses to boot in production), `WhatsAppCloudAdapter` (signed webhook check, message parsing, dedupe by provider message ID), `SmsProvider` interface with a stub.
3. Challenge service: 128-bit URL-safe code, stored hashed, 5-minute TTL, purpose-bound (register, login, recovery, phone change), one active per session and purpose, atomic single use, sender must equal the E.164 phone given at start, generic responses that don't reveal whether a phone exists.
4. Endpoints: `/auth/verification/start|status|complete`, `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/sessions` (list, revoke), `/auth/recovery/start|complete`. Real-time `auth.verification.updated` with polling fallback.
5. Sessions: HttpOnly secure cookie, rotation on login and privilege change, revocation, logout from all devices, CSRF protection. Account state machine from §3.5 with feature-specific restrictions.
6. Passwords: Argon2id, minimum 15 characters, paste allowed, compromised-password check behind an interface (k-anonymity range API with an offline fallback list).
7. Usernames: 3–24 characters, normalized uniqueness, confusable-character check, reserved names, change cooldown.
8. Rate limits from §25.2, `security_events`, and a new-login alert written to the outbox.
9. Screens: `/welcome`, `/login`, `/auth/verify` (prefilled wa.me link, live status, anti-forwarding warning), `/register`, `/forgot-password`, `/reset-password`, `/onboarding` (skippable), `/settings/sessions`.
10. [stretch] Passkey registration and login (WebAuthn) after first sign-in.

## Acceptance
- e2e with the mock provider: verify → register → logout → password login → revoke other session.
- Tests reject: expired, replayed, wrong-purpose, wrong-sender and cross-session challenges; rate limit trips; responses don't enumerate phones.
- WhatsApp adapter integration test with a recorded, signed webhook fixture.
- Mock provider refuses to start with `NODE_ENV=production`.
