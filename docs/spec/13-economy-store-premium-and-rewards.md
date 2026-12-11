## 13. Economy, store, premium and rewards

Lamma should have an internal entertainment economy rather than a financial trading system.

### 13.1 Economy components

| Component | Purpose |
| --- | --- |
| XP | Account progression |
| Levels | Visible progression milestones |
| Earned coins | Non-cash gameplay rewards |
| Purchased credits | Optional purchased cosmetic currency |
| Skill rating | Competitive ability |
| Achievements | Permanent accomplishments |
| Inventory | Owned cosmetics and game packs |
| Gifts | Non-cash cosmetic gifts |
| Missions | Optional activity objectives |
| Lamma Plus | Premium subscription |

Earned coins and purchased credits should have separate ledger balances. Neither is withdrawable as money or exchangeable between users.

### 13.2 Proposed level progression

Level progression uses a versioned XP curve. An illustrative level 11 account may have 5,500 total XP and require another 1,100 XP for level 12. Actual thresholds remain configurable.

### 13.3 Reward rules

| Activity | Example XP | Example coins |
| --- | --- | --- |
| Finish a casual game | 20 | 5 |
| Win an eligible game | 40 | 10 |
| Complete a daily mission | 50 | 20 |
| Earn an achievement | 100 | 30 |
| Finish an eligible ranked battle | 40 | 10 |
| Win a tournament | Configurable | Configurable |
| Complete onboarding | 100 | 25 |

Rewards are subject to daily limits, verified participation and anti-farming rules.

Lamma should not award coins simply for sending large numbers of messages, liking dating profiles or uploading photos. That would incentivize spam and intrusive behavior.

### 13.4 Store UX

The store shows wallet balance, a Lamma Plus promotion and categorized cosmetic products such as profile frames, themes, stickers and animated badges. Prices shown in mocks are illustrative and not finalized store economics.

### 13.5 Store catalog

The store can sell profile frames, animated themes, sticker packs, original game packs, celebration effects, cosmetic gifts and premium subscription benefits.

Every product has an ID, price version, currency, description, preview, availability period, ownership rules and refund policy.

Purchased entitlements are server-side records, not flags stored solely in browser storage.

### 13.6 Lamma Plus

| Benefit | Free account | Plus |
| --- | --- | --- |
| Core games | Yes | Yes |
| Chats and friendships | Yes | Yes |
| Core dating | Yes | Yes |
| Ten gallery photos | Yes | Yes |
| Stories | Yes | Yes |
| Safety and privacy tools | Yes | Yes |
| Premium game packs | Limited | Included packs |
| Exclusive profile themes | Limited | Yes |
| Advanced statistics | Basic | Expanded |
| Additional cosmetics | Limited | Yes |
| Advanced discovery filters | Basic | Expanded |
| Advertising removal | — | Yes, if ads are introduced |

Safety controls, account recovery and basic privacy are never paid features.

### 13.7 Payments

An Egyptian payment provider such as Paymob is a candidate for hosted online checkout, subject to merchant approval and commercial terms. Paymob supports web payments and local payment methods.

```text
Select product
      ↓
Backend creates priced order
      ↓
Payment-provider hosted checkout
      ↓
Payment-provider verified webhook
      ↓
Validate amount, currency and order
      ↓
Atomic entitlement or wallet transaction
      ↓
Receipt and order completion
```

Lamma must never trust a browser redirect as proof of payment.

Payment processing includes pending, paid, failed, canceled, refunded, partially refunded and disputed states. Webhook events must be deduplicated, verified and reconciled against provider records.

Lamma should not store full payment-card numbers or security codes.

### 13.8 Wallet ledger

Every balance change is recorded as an immutable ledger transaction containing a wallet ID, currency type, signed amount, reason, source event ID, timestamp and idempotency key.

Balances are updated atomically. Refunds and corrections produce compensating transactions rather than silently modifying financial history.

Frontend: `/store`, `/wallet`, `/rewards`, `/missions`, `/inventory`, `/plus`, `/checkout`, `/orders`, `/billing`.

Database: `wallets`, `wallet_transactions`, `reward_rules`, `reward_claims`, `xp_events`, `missions`, `user_missions`, `catalog_products`, `catalog_prices`, `inventory_items`, `entitlements`, `orders`, `payment_attempts`, `payment_webhooks`, `refunds`, `subscriptions`, `subscription_events`, `gifts`.

