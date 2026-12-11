CREATE TABLE game_guests (
 id UUID PRIMARY KEY REFERENCES sessions(id),
 user_id UUID REFERENCES users(id),
 created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);
ALTER TABLE game_room_members ADD COLUMN guest_id UUID REFERENCES game_guests(id),
 ADD UNIQUE(room_id,guest_id),
 ADD CHECK (num_nonnulls(user_id,guest_id)=1);
-- Match registration to all seats held by this guest.
CREATE INDEX game_room_members_guest_id_idx ON game_room_members(guest_id);
CREATE FUNCTION private_game_guest() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.guest_id IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM game_rooms r JOIN game_configs c ON c.id=r.config_id
 JOIN game_versions v ON v.id=c.version_id JOIN game_guests g ON g.id=NEW.guest_id
 WHERE r.id=NEW.room_id AND r.kind='PRIVATE_CASUAL' AND v.guests_allowed AND g.user_id IS NULL
 ) THEN RAISE EXCEPTION 'Invalid guest seat'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER private_guest_seats BEFORE INSERT OR UPDATE OF guest_id,room_id ON game_room_members
 FOR EACH ROW EXECUTE FUNCTION private_game_guest();
