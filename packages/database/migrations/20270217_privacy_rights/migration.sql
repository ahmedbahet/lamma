CREATE TABLE "data_export_requests" (
    "id" UUID PRIMARY KEY,
    "user_id" UUID NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "snapshot" JSONB
);
CREATE INDEX "data_export_requests_expires_at_idx" ON "data_export_requests"("expires_at");
CREATE INDEX "data_export_requests_pending_idx" ON "data_export_requests"("id") WHERE "snapshot" IS NULL;

CREATE TABLE "account_deletion_requests" (
    "id" UUID PRIMARY KEY,
    "user_id" UUID NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "policy_versions" (
    "document" VARCHAR(32) NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY ("document", "version")
);
CREATE UNIQUE INDEX "policy_versions_active_key" ON "policy_versions"("document") WHERE "active";

CREATE TABLE "policy_acceptances" (
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "document" VARCHAR(32) NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("user_id", "document", "version"),
    FOREIGN KEY ("document", "version") REFERENCES "policy_versions"("document", "version")
        ON DELETE RESTRICT ON UPDATE CASCADE
);
