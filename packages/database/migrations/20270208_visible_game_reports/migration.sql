ALTER TABLE "safety_reports" DROP CONSTRAINT "safety_reports_source_check";
ALTER TABLE "safety_reports" ADD CONSTRAINT "safety_reports_source_check"
  CHECK ("source" IN ('message', 'story', 'room', 'post', 'profile', 'account', 'photo', 'game_submission', 'game_visible'));
ALTER TABLE "safety_reports" DROP CONSTRAINT "safety_report_guest_source_check";
ALTER TABLE "safety_reports" ADD CONSTRAINT "safety_report_guest_source_check"
  CHECK ("guest_seat_id" IS NULL OR "source" IN ('game_submission', 'game_visible'));
CREATE TABLE "visible_game_reports" (
  "id" UUID NOT NULL PRIMARY KEY,
  "round_id" UUID NOT NULL REFERENCES "game_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "reporter_id" UUID REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "guest_seat_id" UUID REFERENCES "game_room_members"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "target_kind" VARCHAR(12) NOT NULL CHECK ("target_kind" IN ('clue', 'remark', 'bluff')),
  "target_key" VARCHAR(128) NOT NULL,
  "reason" VARCHAR(24) NOT NULL,
  CONSTRAINT "visible_game_report_actor_check" CHECK (("reporter_id" IS NOT NULL) <> ("guest_seat_id" IS NOT NULL))
);
