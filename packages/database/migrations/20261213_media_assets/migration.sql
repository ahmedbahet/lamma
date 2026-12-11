-- CreateEnum
CREATE TYPE "MediaState" AS ENUM ('UPLOAD_PENDING', 'UPLOADED', 'PROCESSING', 'REJECTED', 'REVIEW_REQUIRED', 'READY', 'DELETED');

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "key" UUID NOT NULL,
    "bytes" INTEGER NOT NULL,
    "digest" TEXT,
    "format" TEXT,
    "state" "MediaState" NOT NULL DEFAULT 'UPLOAD_PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "purged_at" TIMESTAMPTZ(3),

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "media_assets_state_updated_at_idx" ON "media_assets"("state", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_owner_id_key_key" ON "media_assets"("owner_id", "key");

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE media_assets ADD CONSTRAINT media_size CHECK (bytes BETWEEN 1 AND 15728640);
