# P16 — XP, achievements, missions, wallet and store
Model: GPT-6.2 Sol · Effort: high
Prerequisites: P15
Spec: 13 §13.1–13.5, §13.8
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. Ledger: `wallets` (separate earned-coin and purchased-credit wallets), immutable `wallet_transactions` with idempotency key and source event, atomic balance update, non-negative constraint, compensating transactions only.
2. XP and levels: `xp_events`, versioned level curve config.
3. Reward rules from §13.3 with daily caps and anti-farming; awarded from verified result events via the outbox; `reward_claims` unique per source event.
4. Achievements and missions: definitions, progress tracking, claim flow.
5. Store: `catalog_products`, `catalog_prices` (versioned), `inventory_items`, `entitlements`; purchase with coins; cosmetics (frames, themes, badges, sticker packs) applied to profiles; cosmetics can't imitate staff or verification badges.
6. Gifts: cosmetic gifts sent in chat (fills the P12 message type).
7. Screens: `/store`, `/wallet`, `/rewards`, `/missions`, `/inventory`; header balance with `wallet.updated`.

## Acceptance
- Concurrent purchases can't overspend (parallel test).
- Replayed result events never duplicate XP or coins.
- Sum of transactions equals balance for every wallet (reconciliation test).
