CREATE TABLE "discovery_preferences" (
  "user_id" UUID PRIMARY KEY REFERENCES "user_profiles"("user_id") ON DELETE CASCADE,
  "language" TEXT NOT NULL DEFAULT '',
  "governorate" TEXT NOT NULL DEFAULT '',
  "games" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "disclosed" BOOLEAN NOT NULL DEFAULT false
);
