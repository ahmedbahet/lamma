ALTER TABLE "matchmaking_tickets" ADD COLUMN "ranked" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "matchmaking_tickets_region_slug_ranked_status_created_at_idx"
  ON "matchmaking_tickets" ("region", "slug", "ranked", "status", "created_at");
