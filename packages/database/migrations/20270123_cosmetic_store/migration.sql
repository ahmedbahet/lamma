CREATE TYPE "CosmeticKind" AS ENUM ('FRAME', 'THEME', 'BADGE', 'STICKERS');

CREATE TABLE "catalog_products" (
  "id" UUID PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "kind" "CosmeticKind" NOT NULL,
  "giftable" BOOLEAN NOT NULL DEFAULT false,
  "available_at" TIMESTAMPTZ(3) NOT NULL,
  "expires_at" TIMESTAMPTZ(3),
  CHECK ("expires_at" IS NULL OR "expires_at" > "available_at"),
  CHECK (("code", "kind"::text) IN (
    ('nile_frame', 'FRAME'), ('cairo_night', 'THEME'), ('hibiscus_badge', 'BADGE'), ('gathering_stickers', 'STICKERS')
  )),
  UNIQUE ("id", "kind")
);

CREATE TABLE "catalog_prices" (
  "id" UUID PRIMARY KEY,
  "product_id" UUID NOT NULL REFERENCES "catalog_products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "currency" "WalletCurrency" NOT NULL,
  "amount" INTEGER NOT NULL CHECK ("amount" > 0),
  "available_at" TIMESTAMPTZ(3) NOT NULL,
  "expires_at" TIMESTAMPTZ(3),
  CHECK ("expires_at" IS NULL OR "expires_at" > "available_at"),
  UNIQUE ("product_id", "version"),
  UNIQUE ("id", "product_id")
);

CREATE FUNCTION "catalog_preserve_price_version"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW."product_id", NEW."version", NEW."currency", NEW."amount", NEW."available_at")
     IS DISTINCT FROM ROW(OLD."product_id", OLD."version", OLD."currency", OLD."amount", OLD."available_at")
  THEN RAISE EXCEPTION 'publish a new catalog price version'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "catalog_preserve_price_version" BEFORE UPDATE ON "catalog_prices"
FOR EACH ROW EXECUTE FUNCTION "catalog_preserve_price_version"();

CREATE TABLE "inventory_items" (
  "id" UUID PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "buyer_id" UUID REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "product_id" UUID NOT NULL,
  "kind" "CosmeticKind" NOT NULL,
  "price_id" UUID NOT NULL,
  "request_id" UUID NOT NULL,
  "acquired_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("product_id", "kind") REFERENCES "catalog_products" ("id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("price_id", "product_id") REFERENCES "catalog_prices" ("id", "product_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("owner_id", "product_id"),
  UNIQUE ("buyer_id", "request_id"),
  UNIQUE ("id", "owner_id", "kind")
);

CREATE TABLE "entitlements" (
  "inventory_id" UUID PRIMARY KEY,
  "owner_id" UUID NOT NULL,
  "kind" "CosmeticKind" NOT NULL,
  "equipped_at" TIMESTAMPTZ(3),
  FOREIGN KEY ("inventory_id", "owner_id", "kind") REFERENCES "inventory_items" ("id", "owner_id", "kind") ON DELETE CASCADE ON UPDATE CASCADE,
  UNIQUE ("inventory_id", "owner_id", "kind")
);
CREATE INDEX "entitlements_owner_id_kind_idx" ON "entitlements" ("owner_id", "kind");
CREATE UNIQUE INDEX "entitlements_equipped_slot_key" ON "entitlements" ("owner_id", "kind") WHERE "equipped_at" IS NOT NULL;

INSERT INTO "catalog_products" ("id", "code", "kind", "giftable", "available_at") VALUES
  ('01940000-0000-7000-8000-000000000164', 'nile_frame', 'FRAME', true, '2026-01-01T00:00:00Z'),
  ('01940000-0000-7000-8000-000000000165', 'cairo_night', 'THEME', false, '2026-01-01T00:00:00Z'),
  ('01940000-0000-7000-8000-000000000166', 'hibiscus_badge', 'BADGE', true, '2026-01-01T00:00:00Z'),
  ('01940000-0000-7000-8000-000000000167', 'gathering_stickers', 'STICKERS', true, '2026-01-01T00:00:00Z');
INSERT INTO "catalog_prices" ("id", "product_id", "version", "currency", "amount", "available_at") VALUES
  ('01940000-0000-7000-8000-000000000168', '01940000-0000-7000-8000-000000000164', 1, 'EARNED_COINS', 25, '2026-01-01T00:00:00Z'),
  ('01940000-0000-7000-8000-000000000169', '01940000-0000-7000-8000-000000000165', 1, 'EARNED_COINS', 35, '2026-01-01T00:00:00Z'),
  ('01940000-0000-7000-8000-00000000016a', '01940000-0000-7000-8000-000000000166', 1, 'EARNED_COINS', 20, '2026-01-01T00:00:00Z'),
  ('01940000-0000-7000-8000-00000000016b', '01940000-0000-7000-8000-000000000167', 1, 'EARNED_COINS', 15, '2026-01-01T00:00:00Z');
