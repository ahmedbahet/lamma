# P17 — Payments, purchased credits and Lamma Plus
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P16
Spec: 13 §13.6–13.7; 35
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. `PaymentProvider` interface; `MockPaymentProvider` (refuses to boot in production); Paymob adapter for hosted checkout with webhook signature verification.
2. `orders`, `payment_attempts`, `payment_webhooks`, `refunds`: states pending, paid, failed, canceled, refunded, partially refunded, disputed. Browser redirects never grant anything.
3. Verified webhook → validate amount, currency, order → atomic credit or entitlement grant; webhooks deduplicated; scheduled reconciliation job.
4. `subscriptions`, `subscription_events`: Lamma Plus plans, renewal, cancel, grace period; benefits from §13.6 resolved through entitlements. Safety and privacy features never paywalled.
5. Screens: `/plus`, `/checkout`, `/orders`, `/billing`; receipts by email.
6. All behind the `payments` flag (ON in dev with the mock provider).

## Acceptance
- A forged redirect grants nothing; a replayed webhook grants once.
- Refund creates a compensating ledger entry and revokes the entitlement where policy says so.
