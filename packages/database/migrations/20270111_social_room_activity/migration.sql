ALTER TABLE "room_events"
  ADD COLUMN "client_id" UUID,
  ADD COLUMN "encrypted_text" BYTEA,
  ADD COLUMN "reaction" VARCHAR(8);

CREATE UNIQUE INDEX "room_events_room_id_actor_id_client_id_key" ON "room_events" ("room_id", "actor_id", "client_id");

ALTER TABLE "room_events" ADD CONSTRAINT "room_interactive_event_shape" CHECK (
  CASE "kind"
    WHEN 'TEXT' THEN "client_id" IS NOT NULL AND "encrypted_text" IS NOT NULL AND "reaction" IS NULL AND "target_id" IS NULL
    WHEN 'REACTION' THEN "client_id" IS NOT NULL AND "encrypted_text" IS NULL AND "reaction" IS NOT NULL AND "target_id" IS NULL
    WHEN 'GAME_INVITE' THEN "client_id" IS NOT NULL AND "encrypted_text" IS NULL AND "reaction" IS NULL AND "target_id" IS NOT NULL
    ELSE "client_id" IS NULL AND "encrypted_text" IS NULL AND "reaction" IS NULL
  END
);
