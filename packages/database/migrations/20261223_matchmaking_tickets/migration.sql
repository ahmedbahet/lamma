CREATE TABLE matchmaking_tickets (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL REFERENCES game_definitions(slug),
  region TEXT NOT NULL CHECK (region IN ('eg', 'mena')),
  status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'MATCHED', 'CANCELLED', 'EXPIRED')),
  room_id UUID REFERENCES game_rooms(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ(3) NOT NULL,
  CHECK (expires_at > created_at),
  CHECK ((status = 'MATCHED') = (room_id IS NOT NULL))
);

-- One outstanding ticket per account and oldest-first matching within each queue.
CREATE UNIQUE INDEX matchmaking_tickets_one_waiting ON matchmaking_tickets(user_id) WHERE status = 'WAITING';
CREATE INDEX matchmaking_tickets_queue ON matchmaking_tickets(region, slug, created_at, id) WHERE status = 'WAITING';
