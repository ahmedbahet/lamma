ALTER TABLE "conversations" ADD COLUMN "avatar_id" UUID;
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_group_avatar_check"
  CHECK ("avatar_id" IS NULL OR "kind" = 'GROUP');
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_avatar_id_fkey"
  FOREIGN KEY ("avatar_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "conversations_avatar_id_idx" ON "conversations"("avatar_id");
