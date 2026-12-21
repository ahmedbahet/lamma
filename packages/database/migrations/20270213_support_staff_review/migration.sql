CREATE TABLE support_ticket_assignments (
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE ON UPDATE CASCADE,
  mfa_at TIMESTAMPTZ(3) NOT NULL,
  PRIMARY KEY (ticket_id, session_id)
);
ALTER TABLE support_ticket_messages ADD COLUMN next_status VARCHAR(20)
  CHECK (next_status IN ('IN_REVIEW', 'WAITING_FOR_USER', 'RESOLVED'));
