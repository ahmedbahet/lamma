ALTER TABLE "game_submission_reports" ALTER COLUMN "reporter_id" DROP NOT NULL;
ALTER TABLE "game_submission_reports" ADD COLUMN "guest_seat_id" UUID REFERENCES "game_room_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "game_submission_reports" ADD CONSTRAINT "game_report_actor_check"
  CHECK (("reporter_id" IS NOT NULL) <> ("guest_seat_id" IS NOT NULL));
ALTER TABLE "safety_reports" ALTER COLUMN "reporter_id" DROP NOT NULL;
ALTER TABLE "safety_reports" ADD COLUMN "guest_seat_id" UUID REFERENCES "game_room_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "safety_reports" ADD CONSTRAINT "safety_report_actor_check"
  CHECK (("reporter_id" IS NOT NULL) <> ("guest_seat_id" IS NOT NULL));
ALTER TABLE "safety_reports" ADD CONSTRAINT "safety_report_guest_source_check"
  CHECK ("guest_seat_id" IS NULL OR "source" = 'game_submission');
