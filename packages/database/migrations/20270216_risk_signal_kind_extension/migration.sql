ALTER TABLE "risk_signals" DROP CONSTRAINT "risk_signals_kind_check";
ALTER TABLE "risk_signals" ADD CONSTRAINT "risk_signals_kind_check" CHECK (
    ("result_id" IS NOT NULL AND "kind" IN ('REPEATED_OPPONENT', 'POSSIBLE_COLLUSION'))
    OR ("subject_id" IS NOT NULL AND "kind" IN ('RATE_LIMIT', 'DUPLICATE_PUBLIC_CONTENT'))
);
