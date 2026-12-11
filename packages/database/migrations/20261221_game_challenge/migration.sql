ALTER TABLE game_rooms ADD COLUMN source_match_id UUID REFERENCES game_matches(id) ON DELETE SET NULL,
 ADD COLUMN replay_kind TEXT CHECK(replay_kind IN ('challenge','rematch'));
-- Creator is the authenticated sharer. Group new rooms by originating match.
CREATE INDEX game_rooms_source_match_id_idx ON game_rooms(source_match_id);