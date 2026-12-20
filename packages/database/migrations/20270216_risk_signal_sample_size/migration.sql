ALTER TABLE "risk_signals" DROP CONSTRAINT "risk_signals_sample_size_check";
ALTER TABLE "risk_signals" ADD CONSTRAINT "risk_signals_sample_size_check" CHECK (
    ("result_id" IS NOT NULL AND "sample_size" >= 3)
    OR ("subject_id" IS NOT NULL AND "sample_size" >= 1)
);
