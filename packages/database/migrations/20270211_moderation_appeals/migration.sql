ALTER TABLE moderation_decisions ADD COLUMN subject_user_id UUID REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX moderation_decisions_subject_user_id_id_idx ON moderation_decisions(subject_user_id, id);

CREATE TABLE appeals (
  id UUID PRIMARY KEY,
  decision_id UUID NOT NULL UNIQUE REFERENCES moderation_decisions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  appellant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  request_id UUID NOT NULL,
  reason VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
