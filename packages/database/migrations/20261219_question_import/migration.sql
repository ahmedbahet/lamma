CREATE TABLE question_import_grants (
 session_id UUID PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK (role='admin'),
 mfa_at TIMESTAMPTZ(3) NOT NULL
);
ALTER TABLE question_bank ADD COLUMN import_key TEXT UNIQUE;
