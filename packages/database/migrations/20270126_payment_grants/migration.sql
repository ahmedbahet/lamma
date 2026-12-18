CREATE TABLE mock_payment_events (
  id UUID PRIMARY KEY,
  attempt_id UUID NOT NULL REFERENCES payment_attempts(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  event_id TEXT NOT NULL UNIQUE,
  observation JSONB NOT NULL CHECK (jsonb_typeof(observation) = 'object'),
  reconciled_at TIMESTAMPTZ(3)
);
-- The scheduler reads the oldest provider observations without a local settlement.
CREATE INDEX mock_payment_events_pending_idx ON mock_payment_events(id) WHERE reconciled_at IS NULL;
