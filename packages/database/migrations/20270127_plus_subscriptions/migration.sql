CREATE TABLE subscriptions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('plus_monthly', 'plus_annual')),
  canceled_at TIMESTAMPTZ(3),
  renewal_failed_at TIMESTAMPTZ(3),
  appearance BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX subscriptions_user_id_key ON subscriptions(user_id);

CREATE TABLE subscription_events (
  id UUID PRIMARY KEY,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  event_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('PAID', 'RENEWAL_FAILED', 'CANCELED', 'RESUMED', 'REVOKED')),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX subscription_events_subscription_id_event_key_key ON subscription_events(subscription_id, event_key);

CREATE TABLE plus_grants (
  order_id UUID PRIMARY KEY REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  starts_at TIMESTAMPTZ(3) NOT NULL,
  ends_at TIMESTAMPTZ(3) NOT NULL,
  revoked_at TIMESTAMPTZ(3),
  CHECK (ends_at > starts_at)
);
CREATE INDEX plus_grants_subscription_id_ends_at_idx ON plus_grants(subscription_id, ends_at);
