CREATE TABLE "timed_feature_restrictions" (
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "feature" VARCHAR(32) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    PRIMARY KEY ("user_id", "feature")
);

CREATE INDEX "timed_feature_restrictions_expires_at_idx" ON "timed_feature_restrictions"("expires_at");
