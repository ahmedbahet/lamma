ALTER TABLE "risk_signals"
    ALTER COLUMN "result_id" DROP NOT NULL,
    ALTER COLUMN "low_user_id" DROP NOT NULL,
    ALTER COLUMN "high_user_id" DROP NOT NULL,
    ADD COLUMN "subject_id" UUID REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD COLUMN "window_start" TIMESTAMPTZ(3),
    ADD CONSTRAINT "risk_signals_source_check" CHECK (
        ("result_id" IS NOT NULL AND "low_user_id" IS NOT NULL AND "high_user_id" IS NOT NULL
            AND "subject_id" IS NULL AND "window_start" IS NULL)
        OR
        ("result_id" IS NULL AND "low_user_id" IS NULL AND "high_user_id" IS NULL
            AND "subject_id" IS NOT NULL AND "window_start" IS NOT NULL
            AND "kind" IN ('RATE_LIMIT', 'DUPLICATE_PUBLIC_CONTENT'))
    );

CREATE UNIQUE INDEX "risk_signals_subject_id_kind_window_start_key"
    ON "risk_signals"("subject_id", "kind", "window_start");
