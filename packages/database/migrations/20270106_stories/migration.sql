-- CreateEnum
CREATE TYPE "StoryAudience" AS ENUM ('EVERYONE', 'FRIENDS', 'CLOSE_FRIENDS', 'CUSTOM');

-- AlterTable
ALTER TABLE "media_assets" ADD COLUMN     "story_only" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "stories" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "delete_at" TIMESTAMPTZ(3) NOT NULL,
    "expired_at" TIMESTAMPTZ(3),
    "deleted_at" TIMESTAMPTZ(3),
    "audience" "StoryAudience" NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "background" TEXT NOT NULL DEFAULT 'violet',
    "sticker" JSONB,

    CONSTRAINT "stories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "story_media" (
    "story_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,

    CONSTRAINT "story_media_pkey" PRIMARY KEY ("story_id")
);

-- CreateTable
CREATE TABLE "story_audiences" (
    "story_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "story_audiences_pkey" PRIMARY KEY ("story_id","user_id")
);

-- CreateTable
CREATE TABLE "story_exclusions" (
    "story_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "story_exclusions_pkey" PRIMARY KEY ("story_id","user_id")
);

-- CreateTable
CREATE TABLE "story_views" (
    "story_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "viewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "story_views_pkey" PRIMARY KEY ("story_id","user_id")
);

-- CreateTable
CREATE TABLE "story_reactions" (
    "story_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "emoji" TEXT NOT NULL,

    CONSTRAINT "story_reactions_pkey" PRIMARY KEY ("story_id","user_id")
);

-- CreateTable
CREATE TABLE "story_polls" (
    "story_id" UUID NOT NULL,
    "question" TEXT NOT NULL,
    "options" TEXT[],

    CONSTRAINT "story_polls_pkey" PRIMARY KEY ("story_id")
);

-- CreateTable
CREATE TABLE "story_poll_votes" (
    "story_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "choice" INTEGER NOT NULL,

    CONSTRAINT "story_poll_votes_pkey" PRIMARY KEY ("story_id","user_id")
);

-- CreateTable
CREATE TABLE "story_reports" (
    "story_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "story_reports_pkey" PRIMARY KEY ("story_id","reporter_id")
);

-- CreateTable
CREATE TABLE "close_friends" (
    "owner_id" UUID NOT NULL,
    "friend_id" UUID NOT NULL,

    CONSTRAINT "close_friends_pkey" PRIMARY KEY ("owner_id","friend_id")
);

-- CreateTable
CREATE TABLE "story_publications" (
    "owner_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "story_publications_pkey" PRIMARY KEY ("owner_id","client_id")
);

-- CreateIndex
CREATE INDEX "stories_owner_id_published_at_id_idx" ON "stories"("owner_id", "published_at", "id");

-- CreateIndex
CREATE INDEX "stories_expired_at_expires_at_idx" ON "stories"("expired_at", "expires_at");

-- CreateIndex
CREATE INDEX "stories_delete_at_id_idx" ON "stories"("delete_at", "id");

-- CreateIndex
CREATE INDEX "stories_deleted_at_idx" ON "stories"("deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "stories_owner_id_client_id_key" ON "stories"("owner_id", "client_id");

-- CreateIndex
CREATE UNIQUE INDEX "stories_id_owner_id_key" ON "stories"("id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "story_media_asset_id_key" ON "story_media"("asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "story_media_story_id_owner_id_key" ON "story_media"("story_id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "story_media_asset_id_owner_id_key" ON "story_media"("asset_id", "owner_id");

-- CreateIndex
CREATE INDEX "story_publications_owner_id_published_at_idx" ON "story_publications"("owner_id", "published_at");

-- CreateIndex
CREATE INDEX "story_publications_published_at_idx" ON "story_publications"("published_at");

-- AddForeignKey
ALTER TABLE "stories" ADD CONSTRAINT "stories_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_media" ADD CONSTRAINT "story_media_story_id_owner_id_fkey" FOREIGN KEY ("story_id", "owner_id") REFERENCES "stories"("id", "owner_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_media" ADD CONSTRAINT "story_media_asset_id_owner_id_fkey" FOREIGN KEY ("asset_id", "owner_id") REFERENCES "media_assets"("id", "owner_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_audiences" ADD CONSTRAINT "story_audiences_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_audiences" ADD CONSTRAINT "story_audiences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_exclusions" ADD CONSTRAINT "story_exclusions_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_exclusions" ADD CONSTRAINT "story_exclusions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_views" ADD CONSTRAINT "story_views_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_views" ADD CONSTRAINT "story_views_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_reactions" ADD CONSTRAINT "story_reactions_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_reactions" ADD CONSTRAINT "story_reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_polls" ADD CONSTRAINT "story_polls_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_poll_votes" ADD CONSTRAINT "story_poll_votes_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "story_polls"("story_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_poll_votes" ADD CONSTRAINT "story_poll_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_reports" ADD CONSTRAINT "story_reports_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_reports" ADD CONSTRAINT "story_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "close_friends" ADD CONSTRAINT "close_friends_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "close_friends" ADD CONSTRAINT "close_friends_friend_id_fkey" FOREIGN KEY ("friend_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "story_publications" ADD CONSTRAINT "story_publications_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Timestamps are UTC and six calendar months clamp to the target month's last day.
ALTER TABLE "stories" ADD CONSTRAINT "stories_retention"
  CHECK ("expires_at" = "published_at" + INTERVAL '24 hours'
    AND "delete_at" = ((("published_at" AT TIME ZONE 'UTC') + INTERVAL '6 months') AT TIME ZONE 'UTC'));
ALTER TABLE "story_polls" ADD CONSTRAINT "story_polls_options" CHECK (cardinality("options") BETWEEN 2 AND 4);
ALTER TABLE "story_poll_votes" ADD CONSTRAINT "story_poll_votes_choice" CHECK ("choice" BETWEEN 0 AND 3);
ALTER TABLE "close_friends" ADD CONSTRAINT "close_friends_no_self" CHECK ("owner_id" <> "friend_id");
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_story_scope" CHECK (NOT "story_only" OR (NOT "chat_only" AND "chat_id" IS NULL AND NOT "voice"));
