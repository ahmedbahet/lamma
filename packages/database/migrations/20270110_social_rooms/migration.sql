-- CreateEnum
CREATE TYPE "SocialRoomKind" AS ENUM ('PUBLIC', 'FRIENDS', 'PRIVATE', 'COMMUNITY', 'UNIVERSITY', 'GAME', 'DISCUSSION', 'SCHEDULED', 'SPEED_DATING');

-- CreateEnum
CREATE TYPE "SocialRoomAccessRole" AS ENUM ('HOST', 'CO_HOST', 'MODERATOR', 'SPEAKER', 'LISTENER');

-- CreateTable
CREATE TABLE "social_rooms" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "community_id" UUID,
    "kind" "SocialRoomKind" NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "language" VARCHAR(12) NOT NULL,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "chat_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "social_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_room_members" (
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "invited_at" TIMESTAMPTZ(3),
    "registered_at" TIMESTAMPTZ(3),
    "joined_at" TIMESTAMPTZ(3),
    "left_at" TIMESTAMPTZ(3),

    CONSTRAINT "social_room_members_pkey" PRIMARY KEY ("room_id","user_id")
);

-- CreateTable
CREATE TABLE "social_room_roles" (
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "access" "SocialRoomAccessRole" NOT NULL,

    CONSTRAINT "social_room_roles_pkey" PRIMARY KEY ("room_id","user_id")
);

-- CreateTable
CREATE TABLE "room_speaking_requests" (
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_speaking_requests_pkey" PRIMARY KEY ("room_id","user_id")
);

-- CreateTable
CREATE TABLE "room_bans" (
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "room_bans_pkey" PRIMARY KEY ("room_id","user_id")
);

-- CreateTable
CREATE TABLE "room_events" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "target_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_reports" (
    "room_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reason" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_reports_pkey" PRIMARY KEY ("room_id","reporter_id")
);

-- CreateTable
CREATE TABLE "room_schedules" (
    "room_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "room_schedules_pkey" PRIMARY KEY ("room_id")
);

-- CreateIndex
CREATE INDEX "social_rooms_ended_at_id_idx" ON "social_rooms"("ended_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "social_rooms_created_by_id_client_id_key" ON "social_rooms"("created_by_id", "client_id");

-- CreateIndex
CREATE INDEX "social_room_members_user_id_room_id_idx" ON "social_room_members"("user_id", "room_id");

-- CreateIndex
CREATE INDEX "room_events_room_id_id_idx" ON "room_events"("room_id", "id");

-- CreateIndex
CREATE INDEX "room_schedules_starts_at_idx" ON "room_schedules"("starts_at");

-- AddForeignKey
ALTER TABLE "social_rooms" ADD CONSTRAINT "social_rooms_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_rooms" ADD CONSTRAINT "social_rooms_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_rooms" ADD CONSTRAINT "social_rooms_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_room_members" ADD CONSTRAINT "social_room_members_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "social_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_room_members" ADD CONSTRAINT "social_room_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_room_roles" ADD CONSTRAINT "social_room_roles_room_id_user_id_fkey" FOREIGN KEY ("room_id", "user_id") REFERENCES "social_room_members"("room_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_speaking_requests" ADD CONSTRAINT "room_speaking_requests_room_id_user_id_fkey" FOREIGN KEY ("room_id", "user_id") REFERENCES "social_room_members"("room_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_bans" ADD CONSTRAINT "room_bans_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "social_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_bans" ADD CONSTRAINT "room_bans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_events" ADD CONSTRAINT "room_events_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "social_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_reports" ADD CONSTRAINT "room_reports_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "social_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_schedules" ADD CONSTRAINT "room_schedules_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "social_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "social_rooms"
  ADD CONSTRAINT "social_room_title_required" CHECK (length(btrim("title")) > 0),
  ADD CONSTRAINT "social_room_community_scope" CHECK (("kind" IN ('COMMUNITY', 'UNIVERSITY')) = ("community_id" IS NOT NULL));

ALTER TABLE "social_room_members"
  ADD CONSTRAINT "social_room_membership_window" CHECK ("left_at" IS NULL OR ("joined_at" IS NOT NULL AND "left_at" >= "joined_at"));

CREATE UNIQUE INDEX "social_room_single_host" ON "social_room_roles" ("room_id") WHERE "access" = 'HOST';
