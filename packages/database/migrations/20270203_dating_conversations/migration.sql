ALTER TYPE "ConversationKind" ADD VALUE 'DATING';

ALTER TABLE "dating_matches" ADD COLUMN "low_chat_at" TIMESTAMPTZ(3), ADD COLUMN "high_chat_at" TIMESTAMPTZ(3);
ALTER TABLE "conversations" ADD COLUMN "dating_match_id" UUID REFERENCES "dating_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "conversations_dating_match_id_key" ON "conversations" ("dating_match_id");

ALTER TABLE "conversations" DROP CONSTRAINT "conversations_shape_check";
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_shape_check" CHECK (
  "next_sequence" >= 1 AND (
    ("kind"::text = 'DIRECT' AND "low_id" IS NOT NULL AND "high_id" IS NOT NULL
      AND "low_id" < "high_id" AND "name" IS NULL AND "creation_key" IS NULL
      AND "creator_id" IN ("low_id", "high_id") AND "dating_match_id" IS NULL)
    OR ("kind"::text = 'GROUP' AND "low_id" IS NULL AND "high_id" IS NULL
      AND "name" IS NOT NULL AND char_length("name") BETWEEN 1 AND 100
      AND "creation_key" IS NOT NULL AND "dating_match_id" IS NULL)
    OR ("kind"::text = 'DATING' AND "low_id" IS NULL AND "high_id" IS NULL
      AND "name" IS NULL AND "creation_key" IS NULL AND "avatar_id" IS NULL AND "dating_match_id" IS NOT NULL)
  )
);
