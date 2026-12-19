CREATE TYPE "DatingInteractionKind" AS ENUM ('LIKE', 'PASS');

CREATE TABLE "dating_interactions" (
    "actor_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "target_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "kind" "DatingInteractionKind" NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    PRIMARY KEY ("actor_id", "target_id"),
    CHECK ("actor_id" <> "target_id")
);

CREATE TABLE "dating_interaction_intents" (
    "actor_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "request_id" UUID NOT NULL,
    "target_id" UUID NOT NULL,
    "kind" "DatingInteractionKind" NOT NULL,
    PRIMARY KEY ("actor_id", "request_id"),
    CHECK ("actor_id" <> "target_id")
);

CREATE TABLE "dating_matches" (
    "id" UUID PRIMARY KEY,
    "low_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "high_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(3),
    CHECK ("low_id" < "high_id")
);
CREATE UNIQUE INDEX "dating_matches_low_id_high_id_key" ON "dating_matches" ("low_id", "high_id");
CREATE INDEX "dating_matches_high_id_id_idx" ON "dating_matches" ("high_id", "id");

CREATE TABLE "dating_match_notices" (
    "match_id" UUID NOT NULL REFERENCES "dating_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "read_at" TIMESTAMPTZ(3),
    PRIMARY KEY ("match_id", "user_id")
);
