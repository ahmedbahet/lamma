CREATE TABLE support_tickets (
  id UUID PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  request_id UUID NOT NULL,
  category VARCHAR(24) NOT NULL CHECK (category IN ('ACCOUNT','SAFETY','TECHNICAL','PAYMENT_DISPUTE','OTHER')),
  subject VARCHAR(120) NOT NULL,
  order_id UUID,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_REVIEW','WAITING_FOR_USER','RESOLVED')),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((category = 'PAYMENT_DISPUTE') = (order_id IS NOT NULL))
);
CREATE UNIQUE INDEX support_tickets_owner_id_request_id_key ON support_tickets (owner_id, request_id);
CREATE INDEX support_tickets_owner_id_id_idx ON support_tickets (owner_id, id);

CREATE TABLE support_ticket_messages (
  id UUID PRIMARY KEY,
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
  author_id UUID REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  request_id UUID NOT NULL,
  body VARCHAR(3000) NOT NULL,
  attachment_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (cardinality(attachment_ids) <= 3)
);
CREATE UNIQUE INDEX support_ticket_messages_ticket_id_request_id_key ON support_ticket_messages(ticket_id, request_id);
CREATE INDEX support_ticket_messages_ticket_id_id_idx ON support_ticket_messages(ticket_id, id);
