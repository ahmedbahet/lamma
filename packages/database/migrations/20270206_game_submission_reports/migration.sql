ALTER TABLE "safety_reports" DROP CONSTRAINT "safety_reports_source_check";
ALTER TABLE "safety_reports" ADD CONSTRAINT "safety_reports_source_check"
  CHECK ("source" IN ('message', 'story', 'room', 'post', 'profile', 'account', 'photo', 'game_submission'));
CREATE TABLE "game_submission_reports" (
  "action_id" UUID NOT NULL PRIMARY KEY REFERENCES "game_actions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "round_id" UUID NOT NULL REFERENCES "game_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "reporter_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "reason" VARCHAR(24) NOT NULL DEFAULT 'other'
);
