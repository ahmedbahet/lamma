CREATE TYPE "FeedMode" AS ENUM ('personalized', 'chronological');

CREATE TABLE "feed_preferences" (
  "user_id" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "mode" "FeedMode" NOT NULL DEFAULT 'personalized'
);

ALTER TABLE "featured_content" ADD CONSTRAINT "featured_content_window" CHECK ("starts_at" < "ends_at");
