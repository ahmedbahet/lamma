CREATE TABLE "outbox_events" (
 "id" UUID PRIMARY KEY,
 "event_type" TEXT NOT NULL,
 "aggregate_id" UUID NOT NULL,
 "correlation_id" UUID NOT NULL,
 "schema_version" INTEGER NOT NULL CHECK ("schema_version" > 0),
 "sequence" INTEGER CHECK ("sequence" >= 0),
 "payload" JSONB NOT NULL,
 "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "published_at" TIMESTAMPTZ(3)
);
-- Poll pending records in occurrence order.
CREATE INDEX "outbox_events_published_at_occurred_at_idx" ON "outbox_events" ("published_at","occurred_at");
CREATE TABLE "audit_logs" (
 "id" UUID PRIMARY KEY,
 "actor_id" UUID,
 "action" TEXT NOT NULL,
 "resource_id" UUID NOT NULL,
 "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "feature_flags" (
 "key" TEXT PRIMARY KEY,
 "enabled" BOOLEAN NOT NULL DEFAULT false,
 "updated_at" TIMESTAMPTZ(3) NOT NULL
);
