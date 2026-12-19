ALTER TABLE "safety_reports" DROP CONSTRAINT "safety_reports_source_check";
ALTER TABLE "safety_reports" ADD CONSTRAINT "safety_reports_source_check"
  CHECK ("source" IN ('message', 'story', 'room', 'post', 'profile', 'account', 'photo'));

CREATE TABLE "direct_safety_reports" (
  "id" UUID NOT NULL PRIMARY KEY,
  "reporter_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "request_id" UUID NOT NULL,
  "source" VARCHAR(24) NOT NULL CHECK ("source" IN ('profile', 'account', 'photo')),
  "subject_id" UUID NOT NULL,
  "reason" VARCHAR(24) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "direct_safety_reports_reporter_id_request_id_key"
  ON "direct_safety_reports" ("reporter_id", "request_id");
