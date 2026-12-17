CREATE TABLE "teams" (
  "id" UUID PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users" ("id") ON UPDATE CASCADE,
  "request_id" UUID NOT NULL,
  "name" VARCHAR(48) NOT NULL CHECK (length(trim("name")) > 0),
  UNIQUE ("owner_id", "request_id")
);
CREATE TABLE "team_members" (
  "team_id" UUID NOT NULL REFERENCES "teams" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users" ("id") ON UPDATE CASCADE,
  "accepted_at" TIMESTAMPTZ(3),
  PRIMARY KEY ("team_id", "user_id")
);
CREATE INDEX "team_members_user_id_idx" ON "team_members" ("user_id");
CREATE TABLE "battle_seats" (
  "battle_id" UUID NOT NULL REFERENCES "battle_matches" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "member_id" UUID NOT NULL UNIQUE REFERENCES "game_room_members" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "side" INTEGER NOT NULL CHECK ("side" IN (0, 1)),
  PRIMARY KEY ("battle_id", "member_id")
);
ALTER TABLE "battle_matches" ADD COLUMN "challenge_day" DATE;
ALTER TABLE "battle_matches" ADD CONSTRAINT "battle_daily_date" CHECK (("mode" = 'DAILY') = ("challenge_day" IS NOT NULL));
