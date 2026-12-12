CREATE TYPE "FriendRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED');
CREATE TABLE "friendships" (
  "low_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "high_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("low_id", "high_id"),
  CONSTRAINT "friendships_canonical" CHECK ("low_id" < "high_id")
);
CREATE TABLE "friend_requests" (
  "id" UUID NOT NULL PRIMARY KEY,
  "request_id" UUID NOT NULL UNIQUE,
  "sender_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "recipient_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "low_id" UUID NOT NULL,
  "high_id" UUID NOT NULL,
  "status" "FriendRequestStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "friend_requests_canonical" CHECK ("low_id" < "high_id" AND (("sender_id" = "low_id" AND "recipient_id" = "high_id") OR ("sender_id" = "high_id" AND "recipient_id" = "low_id")))
);
CREATE UNIQUE INDEX "friend_requests_pending_pair" ON "friend_requests" ("low_id", "high_id") WHERE "status" = 'PENDING';
CREATE INDEX "friend_requests_low_id_high_id_created_at_idx" ON "friend_requests" ("low_id", "high_id", "created_at");
CREATE INDEX "friend_requests_recipient_id_status_created_at_idx" ON "friend_requests" ("recipient_id", "status", "created_at");
CREATE INDEX "friend_requests_sender_id_status_created_at_idx" ON "friend_requests" ("sender_id", "status", "created_at");
