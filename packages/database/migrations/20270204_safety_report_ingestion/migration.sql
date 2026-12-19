CREATE TABLE "safety_reports" (
  "id" UUID NOT NULL PRIMARY KEY,
  "reporter_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "source" VARCHAR(24) NOT NULL,
  "source_key" VARCHAR(100) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "safety_reports_source_check" CHECK ("source" IN ('message', 'story', 'room', 'post'))
);
CREATE UNIQUE INDEX "safety_reports_source_source_key_key" ON "safety_reports" ("source", "source_key");

CREATE TABLE "report_evidence" (
  "id" UUID NOT NULL PRIMARY KEY,
  "report_id" UUID NOT NULL REFERENCES "safety_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "subject_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "report_evidence_report_id_key" ON "report_evidence" ("report_id");
