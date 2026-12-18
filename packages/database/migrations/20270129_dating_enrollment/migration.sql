CREATE TABLE "age_assurance_records" (
    "user_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "passed_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "age_assurance_records_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "age_assurance_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "dating_enrollments" (
    "user_id" UUID NOT NULL,
    "opted_in_at" TIMESTAMPTZ(3) NOT NULL,
    "safety_version" INTEGER NOT NULL CHECK ("safety_version" > 0),
    CONSTRAINT "dating_enrollments_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "dating_enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
