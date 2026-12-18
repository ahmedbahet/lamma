INSERT INTO "reward_rules" ("code", "xp", "coins", "daily_limit") VALUES
  ('DAILY_MISSION', 50, 20, 1),
  ('ACHIEVEMENT', 100, 30, 5);

CREATE TABLE "missions" (
  "id" UUID PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('DAILY', 'ACHIEVEMENT')),
  "progress_rule_code" TEXT REFERENCES "reward_rules" ("code") ON DELETE RESTRICT ON UPDATE CASCADE,
  "goal" INTEGER NOT NULL CHECK ("goal" > 0),
  "enabled" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "user_missions" (
  "id" UUID PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "mission_id" UUID NOT NULL REFERENCES "missions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "period" TEXT NOT NULL CHECK ("period" = 'lifetime' OR "period" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  "completed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("user_id", "mission_id", "period")
);

INSERT INTO "missions" ("id", "code", "kind", "progress_rule_code", "goal") VALUES
  ('01940000-0000-7000-8000-000000000161', 'play_two', 'DAILY', NULL, 2),
  ('01940000-0000-7000-8000-000000000162', 'first_win', 'ACHIEVEMENT', 'GAME_WIN', 1),
  ('01940000-0000-7000-8000-000000000163', 'play_five', 'ACHIEVEMENT', NULL, 5);
