CREATE TYPE "ModerationCaseState" AS ENUM ('SUBMITTED', 'TRIAGED', 'UNDER_REVIEW', 'RESOLVED', 'APPEALED');
CREATE TYPE "ModerationPriority" AS ENUM ('IMMEDIATE', 'SPECIALIST', 'LIVE', 'STANDARD', 'LOW', 'APPEAL');

CREATE TABLE "moderation_cases" (
  "id" UUID NOT NULL PRIMARY KEY,
  "report_id" UUID NOT NULL REFERENCES "safety_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "state" "ModerationCaseState" NOT NULL DEFAULT 'SUBMITTED',
  "priority" "ModerationPriority" NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "moderation_cases_report_id_key" ON "moderation_cases" ("report_id");
