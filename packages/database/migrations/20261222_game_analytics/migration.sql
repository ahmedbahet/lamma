CREATE TABLE game_analytics (
  event_id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  room_id UUID NOT NULL,
  occurred_at TIMESTAMPTZ(3) NOT NULL
);
-- Aggregate funnel counts by event and time without retaining participant identities.
CREATE INDEX game_analytics_name_occurred_at_idx ON game_analytics(name,occurred_at);