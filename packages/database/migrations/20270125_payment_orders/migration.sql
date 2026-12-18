CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'CANCELED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTED');

CREATE TABLE orders (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  request_id UUID NOT NULL,
  product TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL CHECK (currency = 'EGP'),
  credit_quantity INTEGER NOT NULL DEFAULT 0,
  status "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  paid_at TIMESTAMPTZ(3),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT orders_product_quantity_check CHECK (
    (product = 'credits_100' AND credit_quantity > 0) OR
    (product IN ('plus_monthly', 'plus_annual') AND credit_quantity = 0)
  )
);
CREATE UNIQUE INDEX orders_user_id_request_id_key ON orders(user_id, request_id);
CREATE INDEX orders_user_id_id_idx ON orders(user_id, id);

CREATE TABLE payment_attempts (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('mock', 'paymob')),
  provider_order_id TEXT NOT NULL,
  transaction_id TEXT
);
CREATE UNIQUE INDEX payment_attempts_order_id_key ON payment_attempts(order_id);
CREATE UNIQUE INDEX payment_attempts_provider_provider_order_id_key ON payment_attempts(provider, provider_order_id);
CREATE UNIQUE INDEX payment_attempts_provider_transaction_id_key ON payment_attempts(provider, transaction_id);

CREATE TABLE payment_webhooks (
  id UUID PRIMARY KEY,
  attempt_id UUID NOT NULL REFERENCES payment_attempts(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('mock', 'paymob')),
  event_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  received_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX payment_webhooks_provider_event_id_key ON payment_webhooks(provider, event_id);

CREATE TABLE refunds (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  webhook_id UUID NOT NULL REFERENCES payment_webhooks(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  provider_refund_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX refunds_webhook_id_key ON refunds(webhook_id);
CREATE UNIQUE INDEX refunds_order_id_provider_refund_id_key ON refunds(order_id, provider_refund_id);
