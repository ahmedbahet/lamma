CREATE TABLE "user_events" (
 "event_id" UUID PRIMARY KEY,
 "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
 "sequence" INTEGER NOT NULL CHECK ("sequence" > 0),
 "envelope" JSONB NOT NULL,
 UNIQUE ("user_id","sequence")
);
