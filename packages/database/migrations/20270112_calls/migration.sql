CREATE TYPE "CallMode" AS ENUM ('AUDIO', 'VIDEO');
CREATE TYPE "CallState" AS ENUM ('RINGING', 'ACTIVE', 'DECLINED', 'MISSED', 'ENDED');
CREATE TYPE "CallParticipantState" AS ENUM ('INVITED', 'ACCEPTED', 'DECLINED', 'MISSED', 'LEFT');

CREATE TABLE "calls" (
  "id" UUID PRIMARY KEY,
  "initiator_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "client_id" UUID NOT NULL,
  "mode" "CallMode" NOT NULL,
  "state" "CallState" NOT NULL DEFAULT 'RINGING',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ring_until" TIMESTAMPTZ(3) NOT NULL,
  "connected_at" TIMESTAMPTZ(3),
  "ended_at" TIMESTAMPTZ(3),
  CONSTRAINT "call_state_window" CHECK (
    ("state" IN ('RINGING', 'ACTIVE')) = ("ended_at" IS NULL)
    AND ("state" <> 'ACTIVE' OR "connected_at" IS NOT NULL)
  )
);

CREATE UNIQUE INDEX "calls_initiator_id_client_id_key" ON "calls" ("initiator_id", "client_id");
CREATE INDEX "calls_state_ring_until_idx" ON "calls" ("state", "ring_until");

CREATE TABLE "call_participants" (
  "call_id" UUID NOT NULL REFERENCES "calls" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "position" INTEGER NOT NULL CHECK ("position" BETWEEN 0 AND 7),
  "state" "CallParticipantState" NOT NULL DEFAULT 'INVITED',
  "answered_at" TIMESTAMPTZ(3),
  PRIMARY KEY ("call_id", "user_id")
);

CREATE UNIQUE INDEX "call_participants_call_id_position_key" ON "call_participants" ("call_id", "position");
CREATE INDEX "call_participants_user_id_state_call_id_idx" ON "call_participants" ("user_id", "state", "call_id");
