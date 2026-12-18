CREATE TABLE "compatibility_questions" (
  "key" TEXT PRIMARY KEY,
  "category" TEXT NOT NULL CHECK ("category" IN ('values', 'lifestyle'))
);
INSERT INTO "compatibility_questions" ("key", "category") VALUES
  ('planning', 'values'), ('new_things', 'values'), ('quiet_evenings', 'lifestyle'), ('outdoor_time', 'lifestyle');

CREATE TABLE "compatibility_answers" (
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "question_key" TEXT NOT NULL REFERENCES "compatibility_questions"("key") ON DELETE CASCADE ON UPDATE CASCADE,
  "value" INTEGER NOT NULL CHECK ("value" BETWEEN 1 AND 5),
  PRIMARY KEY ("user_id", "question_key")
);

CREATE TABLE "blind_date_sessions" (
  "id" UUID PRIMARY KEY,
  "stage" TEXT NOT NULL DEFAULT 'QUEUED' CHECK ("stage" IN ('QUEUED','PLAYING','REVEALED','CLOSED')),
  "turn" INTEGER NOT NULL DEFAULT 0 CHECK ("turn" BETWEEN 0 AND 4),
  "game" JSONB,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "blind_date_sessions_stage_created_at_idx" ON "blind_date_sessions" ("stage", "created_at");

CREATE TABLE "blind_date_participants" (
  "session_id" UUID NOT NULL REFERENCES "blind_date_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "seat" INTEGER NOT NULL CHECK ("seat" IN (1,2)),
  "active" BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY ("session_id", "user_id"),
  UNIQUE ("session_id", "seat")
);
CREATE UNIQUE INDEX "blind_date_one_active_participation" ON "blind_date_participants" ("user_id") WHERE "active";

CREATE TABLE "blind_date_commands" (
  "session_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "request_id" UUID NOT NULL,
  "fingerprint" TEXT NOT NULL,
  PRIMARY KEY ("session_id", "user_id", "request_id"),
  FOREIGN KEY ("session_id", "user_id") REFERENCES "blind_date_participants"("session_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "compatibility_results" (
  "session_id" UUID PRIMARY KEY REFERENCES "blind_date_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "matched" INTEGER NOT NULL CHECK ("matched" >= 0),
  "different" INTEGER NOT NULL CHECK ("different" >= 0),
  "declined" INTEGER NOT NULL CHECK ("declined" >= 0),
  CHECK ("matched" + "different" + "declined" = 3)
);

CREATE TABLE "blind_date_reports" (
  "session_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "reason" TEXT NOT NULL CHECK ("reason" IN ('HARASSMENT','SAFETY','SPAM','OTHER')),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("session_id", "user_id"),
  FOREIGN KEY ("session_id", "user_id") REFERENCES "blind_date_participants"("session_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "blind_date_messages" (
  "id" UUID PRIMARY KEY,
  "session_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "phrase" TEXT NOT NULL CHECK ("phrase" IN ('hello','nice_to_meet','same_here','good_game','thanks')),
  FOREIGN KEY ("session_id", "user_id") REFERENCES "blind_date_participants"("session_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "blind_date_messages_session_id_id_idx" ON "blind_date_messages" ("session_id", "id");
