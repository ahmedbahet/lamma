CREATE TABLE game_definitions (
  id UUID PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  enabled BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE game_versions (
  id UUID PRIMARY KEY,
  definition_id UUID NOT NULL REFERENCES game_definitions(id),
  version TEXT NOT NULL,
  min_players INTEGER NOT NULL,
  max_players INTEGER NOT NULL,
  guests_allowed BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (definition_id, version),
  CHECK (min_players >= 1 AND max_players >= min_players)
);

CREATE TABLE game_configs (
  id UUID PRIMARY KEY,
  version_id UUID NOT NULL REFERENCES game_versions(id),
  settings JSONB NOT NULL
);

CREATE TABLE game_rooms (
  id UUID PRIMARY KEY,
  config_id UUID NOT NULL UNIQUE REFERENCES game_configs(id),
  kind TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT 'LOBBY',
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  creator_id UUID NOT NULL REFERENCES users(id),
  request_id UUID NOT NULL,
  UNIQUE (creator_id, request_id),
  CHECK (kind IN ('PUBLIC_CASUAL','PRIVATE_CASUAL','FRIENDS_ONLY','RANKED','TOURNAMENT','COMMUNITY','DATING_GAME','TRAINING')),
  CHECK (phase IN ('LOBBY','STARTED','CLOSED'))
);

CREATE TABLE game_room_members (
  id UUID PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id),
  host BOOLEAN NOT NULL DEFAULT false,
  ready BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  left_at TIMESTAMPTZ(3),
  kicked BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (room_id, user_id),
  CHECK (NOT host OR (left_at IS NULL AND user_id IS NOT NULL))
);
CREATE INDEX game_room_members_user_id_left_at_idx ON game_room_members(user_id, left_at);

CREATE UNIQUE INDEX game_room_host ON game_room_members(room_id) WHERE host;

CREATE TABLE game_invites (
  id UUID PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ(3) NOT NULL,
  revoked_at TIMESTAMPTZ(3)
);
CREATE INDEX game_invites_room_id_revoked_at_idx ON game_invites(room_id, revoked_at);

CREATE TABLE game_matches (
  id UUID PRIMARY KEY,
  room_id UUID NOT NULL UNIQUE REFERENCES game_rooms(id) ON DELETE CASCADE,
  phase TEXT NOT NULL DEFAULT 'CREATED',
  state_version INTEGER NOT NULL DEFAULT 0,
  deadline TIMESTAMPTZ(3),
  fence INTEGER NOT NULL DEFAULT 0,
  seed INTEGER NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CHECK (state_version >= 0),
  CHECK (phase IN ('CREATED','LOBBY','COUNTDOWN','ROUND_ACTIVE','ROUND_RESOLVING','ROUND_RESULTS','MATCH_FINISHED','RESULTS_PERSISTED','CANCELLED','CLOSED','RECOVERING'))
);
CREATE INDEX game_matches_phase_deadline_idx ON game_matches(phase, deadline);

CREATE TABLE game_rounds (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES game_matches(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  started_at TIMESTAMPTZ(3) NOT NULL,
  ended_at TIMESTAMPTZ(3),
  UNIQUE (match_id, number),
  CHECK (number > 0),
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE TABLE game_actions (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES game_matches(id) ON DELETE CASCADE,
  state_version INTEGER NOT NULL,
  player_id UUID REFERENCES game_room_members(id),
  payload JSONB NOT NULL,
  occurred_at TIMESTAMPTZ(3) NOT NULL,
  UNIQUE (match_id, state_version),
  CHECK (state_version > 0)
);

CREATE TABLE game_snapshots (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES game_matches(id) ON DELETE CASCADE,
  state_version INTEGER NOT NULL,
  frame JSONB NOT NULL,
  UNIQUE (match_id, state_version),
  CHECK (state_version >= 0)
);

CREATE TABLE game_results (
  id UUID PRIMARY KEY,
  match_id UUID NOT NULL UNIQUE REFERENCES game_matches(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL UNIQUE,
  result JSONB NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE question_bank (
  id UUID PRIMARY KEY,
  definition_id UUID NOT NULL REFERENCES game_definitions(id),
  status TEXT NOT NULL DEFAULT 'pending_review',
  category TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  source TEXT,
  reviewed_at TIMESTAMPTZ(3),
  CHECK (status IN ('pending_review','approved','rejected')),
  CHECK (status <> 'approved' OR reviewed_at IS NOT NULL)
);

CREATE TABLE question_translations (
  id UUID PRIMARY KEY,
  question_id UUID NOT NULL REFERENCES question_bank(id) ON DELETE CASCADE,
  locale TEXT NOT NULL,
  content JSONB NOT NULL,
  UNIQUE (question_id, locale)
);

CREATE TABLE question_reviews (
  id UUID PRIMARY KEY,
  question_id UUID NOT NULL REFERENCES question_bank(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CHECK (decision IN ('approved','rejected'))
);
CREATE INDEX question_reviews_question_id_created_at_idx ON question_reviews(question_id, created_at);
