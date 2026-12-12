-- Resolve the high side of canonical pairs for mutual-friend suggestions.
CREATE INDEX friendships_high_id_low_id_idx ON friendships(high_id,low_id);
-- Find the viewer's latest shared game rooms for discovery.
CREATE INDEX game_room_members_user_id_joined_at_idx ON game_room_members(user_id,joined_at DESC);
