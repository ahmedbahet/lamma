CREATE TABLE "reward_rules" (
  "code" TEXT PRIMARY KEY,
  "xp" INTEGER NOT NULL CHECK ("xp" >= 0),
  "coins" INTEGER NOT NULL CHECK ("coins" >= 0),
  "daily_limit" INTEGER NOT NULL CHECK ("daily_limit" > 0),
  "enabled" BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO "reward_rules" ("code", "xp", "coins", "daily_limit", "enabled") VALUES
  ('CASUAL_FINISH', 20, 5, 8, true),
  ('GAME_WIN', 40, 10, 5, true),
  ('RANKED_FINISH', 40, 10, 5, true),
  ('ONBOARDING', 100, 25, 1, true),
  ('TOURNAMENT_WIN', 0, 0, 1, false);

CREATE TABLE "reward_claims" (
  "id" UUID PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "rule_code" TEXT NOT NULL REFERENCES "reward_rules" ("code") ON DELETE RESTRICT ON UPDATE CASCADE,
  "source_id" UUID NOT NULL,
  "source_event_id" UUID NOT NULL,
  "activity_day" DATE NOT NULL,
  "opponents" TEXT,
  "xp" INTEGER NOT NULL CHECK ("xp" >= 0),
  "coins" INTEGER NOT NULL CHECK ("coins" >= 0),
  UNIQUE ("user_id", "source_id"),
  UNIQUE ("user_id", "source_event_id")
);
CREATE INDEX "reward_claims_user_id_activity_day_rule_code_idx" ON "reward_claims" ("user_id", "activity_day", "rule_code");
