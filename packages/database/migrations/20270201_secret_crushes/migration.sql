CREATE TABLE "secret_crushes" (
    "actor_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "slot" INTEGER NOT NULL CHECK ("slot" BETWEEN 1 AND 5),
    "target_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    PRIMARY KEY ("actor_id", "slot"),
    CHECK ("actor_id" <> "target_id")
);
CREATE UNIQUE INDEX "secret_crushes_actor_id_target_id_key" ON "secret_crushes" ("actor_id", "target_id");

CREATE TABLE "secret_crush_intents" (
    "actor_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "request_id" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "selection" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("actor_id", "request_id")
);
CREATE INDEX "secret_crush_intents_actor_id_created_at_idx" ON "secret_crush_intents" ("actor_id", "created_at");
