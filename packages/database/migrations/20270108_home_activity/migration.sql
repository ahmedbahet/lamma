-- CreateEnum
CREATE TYPE "ActivityKind" AS ENUM ('GAME_COMPLETED', 'PUBLIC_ROOM_OPENED');

-- CreateTable
CREATE TABLE "activity_events" (
    "id" UUID NOT NULL,
    "kind" "ActivityKind" NOT NULL,
    "actor_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "activity_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_hides" (
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "activity_hides_pkey" PRIMARY KEY ("event_id","user_id")
);

-- CreateTable
CREATE TABLE "activity_feedback" (
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reaction" TEXT,
    "report" TEXT,

    CONSTRAINT "activity_feedback_pkey" PRIMARY KEY ("event_id","user_id")
);

-- CreateTable
CREATE TABLE "activity_comments" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "featured_content" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "featured_content_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activity_events_actor_id_occurred_at_id_idx" ON "activity_events"("actor_id", "occurred_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "activity_events_kind_room_id_actor_id_key" ON "activity_events"("kind", "room_id", "actor_id");

-- CreateIndex
CREATE INDEX "activity_comments_event_id_created_at_id_idx" ON "activity_comments"("event_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "activity_comments_event_id_user_id_client_id_key" ON "activity_comments"("event_id", "user_id", "client_id");

-- CreateIndex
CREATE INDEX "featured_content_active_position_id_idx" ON "featured_content"("active", "position", "id");

-- AddForeignKey
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_hides" ADD CONSTRAINT "activity_hides_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "activity_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_hides" ADD CONSTRAINT "activity_hides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_feedback" ADD CONSTRAINT "activity_feedback_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "activity_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_feedback" ADD CONSTRAINT "activity_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_comments" ADD CONSTRAINT "activity_comments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "activity_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_comments" ADD CONSTRAINT "activity_comments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

