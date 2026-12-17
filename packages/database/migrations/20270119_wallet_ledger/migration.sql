CREATE TYPE "WalletCurrency" AS ENUM ('EARNED_COINS', 'PURCHASED_CREDITS');
CREATE TYPE "WalletReason" AS ENUM ('REWARD', 'PURCHASE', 'GIFT', 'FIXTURE', 'CORRECTION');

CREATE TABLE "wallets" (
  "id" UUID PRIMARY KEY,
  "user_id" UUID REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "currency" "WalletCurrency" NOT NULL,
  "balance" INTEGER NOT NULL DEFAULT 0 CHECK ("balance" >= 0),
  UNIQUE ("user_id", "currency"),
  UNIQUE ("id", "currency")
);

CREATE TABLE "wallet_transactions" (
  "id" UUID PRIMARY KEY,
  "wallet_id" UUID NOT NULL,
  "currency" "WalletCurrency" NOT NULL,
  "amount" INTEGER NOT NULL CHECK ("amount" <> 0),
  "reason" "WalletReason" NOT NULL,
  "source_event_id" UUID NOT NULL,
  "idempotency_key" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("wallet_id", "currency") REFERENCES "wallets" ("id", "currency") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("wallet_id", "idempotency_key"),
  CHECK (
    ("reason" = 'REWARD' AND "amount" > 0 AND "currency" = 'EARNED_COINS') OR
    ("reason" IN ('PURCHASE', 'GIFT') AND "amount" < 0 AND "currency" = 'EARNED_COINS') OR
    ("reason" = 'FIXTURE' AND "amount" > 0) OR "reason" = 'CORRECTION'
  )
);
CREATE INDEX "wallet_transactions_wallet_id_id_idx" ON "wallet_transactions" ("wallet_id", "id");

CREATE FUNCTION "wallet_apply_transaction"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "wallets" SET "balance" = "balance" + NEW."amount" WHERE "id" = NEW."wallet_id";
  RETURN NEW;
END;
$$;
CREATE TRIGGER "wallet_apply_transaction" AFTER INSERT ON "wallet_transactions"
FOR EACH ROW EXECUTE FUNCTION "wallet_apply_transaction"();

CREATE FUNCTION "wallet_require_transaction"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."balance" <> 0 THEN RAISE EXCEPTION 'new wallet must be empty'; END IF;
  ELSIF NEW."balance" IS DISTINCT FROM OLD."balance" AND pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'balance changes require a wallet transaction';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "wallet_require_transaction" BEFORE INSERT OR UPDATE ON "wallets"
FOR EACH ROW EXECUTE FUNCTION "wallet_require_transaction"();

CREATE FUNCTION "wallet_immutable_transaction"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'wallet transactions are immutable';
END;
$$;
CREATE TRIGGER "wallet_immutable_transaction" BEFORE UPDATE OR DELETE ON "wallet_transactions"
FOR EACH ROW EXECUTE FUNCTION "wallet_immutable_transaction"();
