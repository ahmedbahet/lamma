CREATE TABLE "tournaments" (
  "id" UUID PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users" ("id") ON UPDATE CASCADE,
  "request_id" UUID NOT NULL,
  "version_id" UUID NOT NULL REFERENCES "game_versions" ("id") ON UPDATE CASCADE,
  "title" VARCHAR(72) NOT NULL,
  "format" TEXT NOT NULL CHECK ("format" IN ('SINGLE', 'DOUBLE', 'ROUND_ROBIN', 'GROUPS')),
  "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT','PUBLISHED','REGISTRATION_OPEN','REGISTRATION_CLOSED','SEEDED','ACTIVE','COMPLETED','CANCELED','ARCHIVED')),
  "capacity" INT NOT NULL CHECK ("capacity" BETWEEN 2 AND 32),
  "min_rating" INT NOT NULL DEFAULT 0 CHECK ("min_rating" >= 0),
  "seeding" TEXT NOT NULL CHECK ("seeding" IN ('RATING','REGISTRATION')),
  "tie_break" TEXT NOT NULL CHECK ("tie_break" IN ('SEED','REPLAY')),
  "reward" VARCHAR(120) CHECK ("reward" IN ('BADGE', 'TITLE')),
  "opens_at" TIMESTAMPTZ(3) NOT NULL,
  "closes_at" TIMESTAMPTZ(3) NOT NULL,
  "starts_at" TIMESTAMPTZ(3) NOT NULL,
  "match_window" INT NOT NULL CHECK ("match_window" BETWEEN 5 AND 1440),
  "champion_entry_id" UUID,
  CHECK ("opens_at" < "closes_at" AND "closes_at" <= "starts_at"),
  UNIQUE ("owner_id", "request_id")
);
CREATE INDEX "tournaments_status_starts_at_idx" ON "tournaments" ("status", "starts_at");
CREATE TABLE "tournament_entries" (
  "id" UUID PRIMARY KEY,
  "tournament_id" UUID NOT NULL REFERENCES "tournaments" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users" ("id") ON UPDATE CASCADE,
  "rating" INT NOT NULL CHECK ("rating" >= 0),
  "seed" INT CHECK ("seed" > 0),
  UNIQUE ("tournament_id", "user_id"),
  UNIQUE ("tournament_id", "seed"),
  UNIQUE ("tournament_id", "id")
);
ALTER TABLE "tournaments" ADD FOREIGN KEY ("id", "champion_entry_id") REFERENCES "tournament_entries" ("tournament_id", "id") ON UPDATE CASCADE;
CREATE TABLE "tournament_brackets" (
  "id" UUID PRIMARY KEY,
  "tournament_id" UUID NOT NULL REFERENCES "tournaments" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "round" INT NOT NULL CHECK ("round" > 0),
  "kind" TEXT NOT NULL CHECK ("kind" IN ('ELIMINATION','LEAGUE','GROUPS')),
  UNIQUE ("tournament_id", "round"),
  UNIQUE ("tournament_id", "id")
);
CREATE TABLE "tournament_matches" (
  "id" UUID PRIMARY KEY,
  "tournament_id" UUID NOT NULL,
  "bracket_id" UUID NOT NULL,
  "position" INT NOT NULL CHECK ("position" >= 0),
  "group" INT,
  "a_id" UUID NOT NULL,
  "b_id" UUID NOT NULL,
  "winner_id" UUID,
  "room_id" UUID UNIQUE REFERENCES "game_rooms" ("id") ON UPDATE CASCADE,
  "result_id" UUID UNIQUE REFERENCES "game_results" ("id") ON UPDATE CASCADE,
  "outcome" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("outcome" IN ('PENDING','PLAYED','DRAW','FORFEIT','NO_SHOW','CORRECTED')),
  "scheduled_at" TIMESTAMPTZ(3) NOT NULL,
  "due_at" TIMESTAMPTZ(3) NOT NULL,
  FOREIGN KEY ("tournament_id", "bracket_id") REFERENCES "tournament_brackets" ("tournament_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("tournament_id", "a_id") REFERENCES "tournament_entries" ("tournament_id", "id") ON UPDATE CASCADE,
  FOREIGN KEY ("tournament_id", "b_id") REFERENCES "tournament_entries" ("tournament_id", "id") ON UPDATE CASCADE,
  CHECK ("a_id" <> "b_id"),
  CHECK ("winner_id" IS NULL OR "winner_id" IN ("a_id", "b_id")),
  CHECK (("outcome" IN ('PENDING','DRAW')) = ("winner_id" IS NULL)),
  CHECK ("scheduled_at" < "due_at"),
  UNIQUE ("bracket_id", "position")
);
CREATE INDEX "tournament_matches_tournament_id_outcome_idx" ON "tournament_matches" ("tournament_id", "outcome");
CREATE TABLE "competitive_disputes" (
  "id" UUID PRIMARY KEY,
  "match_id" UUID NOT NULL REFERENCES "tournament_matches" ("id") ON UPDATE CASCADE,
  "actor_id" UUID NOT NULL REFERENCES "users" ("id") ON UPDATE CASCADE,
  "request_id" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN','CORRECTED','DISMISSED')),
  "previous_winner_id" UUID,
  "corrected_winner_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("actor_id", "request_id")
);
CREATE INDEX "competitive_disputes_match_id_status_idx" ON "competitive_disputes" ("match_id", "status");
CREATE TABLE "tournament_review_grants" (
  "tournament_id" UUID NOT NULL REFERENCES "tournaments" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "session_id" UUID NOT NULL REFERENCES "sessions" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "mfa_at" TIMESTAMPTZ(3) NOT NULL,
  PRIMARY KEY ("tournament_id", "session_id")
);
