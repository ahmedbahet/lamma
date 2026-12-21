CREATE TABLE staff_accounts (
 id uuid PRIMARY KEY, role text NOT NULL CHECK(role IN ('owner','admin','moderator','games','support','finance','analyst','devops')),
 enabled boolean NOT NULL DEFAULT false, credential_id text UNIQUE NOT NULL, public_key bytea NOT NULL,
 counter bigint NOT NULL DEFAULT 0, last_step bigint NOT NULL DEFAULT -1
);
CREATE TABLE staff_sessions (
 hash text PRIMARY KEY, staff_id uuid NOT NULL REFERENCES staff_accounts(id) ON DELETE CASCADE,
 expires_at timestamptz(3) NOT NULL
);
CREATE TABLE staff_challenges (challenge text PRIMARY KEY, expires_at timestamptz(3) NOT NULL);
