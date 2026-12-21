ALTER TABLE "account_deletion_requests"
    ADD COLUMN "erase_at" TIMESTAMPTZ(3),
    ADD COLUMN "erased_at" TIMESTAMPTZ(3),
    ADD COLUMN "expedited_by" UUID,
    ADD COLUMN "expedited_at" TIMESTAMPTZ(3);

UPDATE "account_deletion_requests"
SET "erase_at" = (("requested_at" AT TIME ZONE 'UTC') + INTERVAL '6 months') AT TIME ZONE 'UTC'
WHERE "erase_at" IS NULL;

ALTER TABLE "account_deletion_requests"
    ALTER COLUMN "erase_at" SET NOT NULL,
    ADD CONSTRAINT "account_deletion_requests_expedition_check"
        CHECK (("expedited_by" IS NULL) = ("expedited_at" IS NULL));

CREATE INDEX "account_deletion_requests_due_idx"
    ON "account_deletion_requests"("erase_at", "id") WHERE "erased_at" IS NULL;
