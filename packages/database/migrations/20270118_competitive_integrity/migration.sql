CREATE TABLE "risk_signals" (
  "id" UUID PRIMARY KEY,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('REPEATED_OPPONENT','POSSIBLE_COLLUSION')),
  "result_id" UUID NOT NULL REFERENCES "game_results" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "low_user_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "high_user_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "sample_size" INTEGER NOT NULL CHECK ("sample_size" >= 3),
  "observed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("low_user_id" < "high_user_id"),
  UNIQUE ("result_id", "kind")
);
CREATE INDEX "risk_signals_kind_observed_at_idx" ON "risk_signals" ("kind", "observed_at");
