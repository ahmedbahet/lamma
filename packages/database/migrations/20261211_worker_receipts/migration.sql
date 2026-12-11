CREATE TABLE "example_receipts" (
 "event_id" UUID PRIMARY KEY REFERENCES "outbox_events" ("id"),
 "delivered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
