ALTER TABLE game_submission_reports ADD COLUMN target_seat_id UUID, ADD COLUMN target_account_id UUID;
ALTER TABLE visible_game_reports ADD COLUMN target_seat_id UUID, ADD COLUMN target_account_id UUID;
ALTER TABLE game_submission_reports ADD CONSTRAINT game_submission_target_check
  CHECK ((target_seat_id IS NULL) = (target_account_id IS NULL));
ALTER TABLE visible_game_reports ADD CONSTRAINT visible_game_target_check
  CHECK ((target_seat_id IS NULL) = (target_account_id IS NULL));
