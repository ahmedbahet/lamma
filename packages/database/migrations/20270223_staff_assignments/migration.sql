CREATE TABLE staff_assignments (
 staff_id uuid NOT NULL REFERENCES staff_accounts(id) ON DELETE CASCADE,
 section text NOT NULL CHECK (section IN ('users','support','moderation','dating','payments','subscriptions')),
 resource_id uuid NOT NULL,
 PRIMARY KEY(staff_id,section,resource_id)
);
