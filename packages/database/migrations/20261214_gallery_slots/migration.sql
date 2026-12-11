-- CreateTable
CREATE TABLE "user_photos" (
    "asset_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "slot" INTEGER NOT NULL,
    "caption" TEXT NOT NULL DEFAULT '',
    "audience" "Audience" NOT NULL DEFAULT 'PRIVATE',

    CONSTRAINT "user_photos_pkey" PRIMARY KEY ("asset_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_photos_asset_id_owner_id_key" ON "user_photos"("asset_id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_photos_owner_id_slot_key" ON "user_photos"("owner_id", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_id_owner_id_key" ON "media_assets"("id", "owner_id");

-- AddForeignKey
ALTER TABLE "user_photos" ADD CONSTRAINT "user_photos_asset_id_owner_id_fkey" FOREIGN KEY ("asset_id", "owner_id") REFERENCES "media_assets"("id", "owner_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE user_photos ADD CONSTRAINT numbered_slot CHECK (slot BETWEEN 0 AND 10);
-- Slot zero is the primary profile photo, outside the ten gallery slots.
CREATE UNIQUE INDEX one_primary_photo ON user_photos(owner_id) WHERE slot=0;
