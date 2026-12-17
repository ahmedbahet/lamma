CREATE TYPE "BattleMode" AS ENUM ('RANKED', 'DUEL', 'PAIRS', 'SQUAD', 'FRIENDLY', 'DAILY');

CREATE TABLE "seasons" (
  "id" UUID PRIMARY KEY,
  "number" INTEGER NOT NULL UNIQUE CHECK ("number" > 0),
  "starts_at" TIMESTAMPTZ(3) NOT NULL,
  "ends_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "season_valid_window" CHECK ("starts_at" < "ends_at"),
  CONSTRAINT "season_disjoint_windows" EXCLUDE USING gist (tstzrange("starts_at", "ends_at", '[)') WITH &&)
);

CREATE TABLE "battle_matches" (
  "id" UUID PRIMARY KEY,
  "room_id" UUID NOT NULL UNIQUE REFERENCES "game_rooms" ("id") ON UPDATE CASCADE,
  "version_id" UUID NOT NULL REFERENCES "game_versions" ("id") ON UPDATE CASCADE,
  "season_id" UUID REFERENCES "seasons" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "mode" "BattleMode" NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "battle_ranked_season" CHECK (("mode" = 'RANKED') = ("season_id" IS NOT NULL))
);

CREATE TABLE "player_ratings" (
  "id" UUID PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "users" ("id") ON UPDATE CASCADE,
  "version_id" UUID NOT NULL REFERENCES "game_versions" ("id") ON UPDATE CASCADE,
  "season_id" UUID NOT NULL REFERENCES "seasons" ("id") ON UPDATE CASCADE,
  "rating" INTEGER NOT NULL DEFAULT 1200 CHECK ("rating" >= 0),
  "games" INTEGER NOT NULL DEFAULT 0 CHECK ("games" >= 0),
  UNIQUE ("season_id", "version_id", "user_id")
);

CREATE TABLE "rating_history" (
  "id" UUID PRIMARY KEY,
  "rating_id" UUID NOT NULL REFERENCES "player_ratings" ("id") ON UPDATE CASCADE,
  "result_id" UUID NOT NULL REFERENCES "game_results" ("id") ON UPDATE CASCADE,
  "before" INTEGER NOT NULL CHECK ("before" >= 0),
  "after" INTEGER NOT NULL CHECK ("after" >= 0),
  "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("result_id", "rating_id")
);

CREATE INDEX "rating_history_rating_id_recorded_at_idx" ON "rating_history" ("rating_id", "recorded_at");

CREATE TABLE "leaderboard_entries" (
  "rating_id" UUID PRIMARY KEY REFERENCES "player_ratings" ("id") ON UPDATE CASCADE,
  "score" INTEGER NOT NULL CHECK ("score" >= 0),
  "updated_at" TIMESTAMPTZ(3) NOT NULL
);
