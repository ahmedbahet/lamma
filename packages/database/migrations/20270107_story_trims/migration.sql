ALTER TABLE "media_assets"
  ADD COLUMN "trim_start_ms" INTEGER,
  ADD COLUMN "trim_duration_ms" INTEGER,
  ADD CONSTRAINT "story_trim_bounds" CHECK (
    ("trim_start_ms" IS NULL AND "trim_duration_ms" IS NULL) OR
    ("story_only" AND "video" AND "trim_start_ms" IS NOT NULL AND "trim_duration_ms" IS NOT NULL
      AND "trim_start_ms" BETWEEN 0 AND 600000 AND "trim_duration_ms" BETWEEN 250 AND 30000)
  );
