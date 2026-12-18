CREATE TABLE "dating_profiles" (
    "user_id" UUID NOT NULL,
    "biography" TEXT NOT NULL DEFAULT '',
    "gender" TEXT NOT NULL CHECK ("gender" IN ('woman', 'man', 'another')),
    "region" TEXT NOT NULL,
    "show_region" BOOLEAN NOT NULL DEFAULT false,
    "language" TEXT NOT NULL CHECK ("language" IN ('ar-EG', 'en')),
    "interests" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "games" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "prompts" JSONB NOT NULL DEFAULT '[]',
    "photo_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[] CHECK (cardinality("photo_ids") <= 6),
    CONSTRAINT "dating_profiles_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "dating_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "dating_preferences" (
    "user_id" UUID NOT NULL,
    "min_age" INTEGER NOT NULL CHECK ("min_age" >= 18),
    "max_age" INTEGER NOT NULL CHECK ("max_age" <= 120 AND "max_age" >= "min_age"),
    "genders" TEXT[] NOT NULL CHECK (cardinality("genders") BETWEEN 1 AND 3),
    "regions" TEXT[] NOT NULL,
    "discoverable" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "dating_preferences_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "dating_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "dating_profiles"("user_id") ON DELETE CASCADE ON UPDATE CASCADE
);
