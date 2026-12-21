CREATE TABLE staff_approvals (
 id uuid PRIMARY KEY, requester uuid NOT NULL REFERENCES staff_accounts(id),
 approver uuid REFERENCES staff_accounts(id), operation text NOT NULL CHECK(operation IN ('export','adjust','role')),
 payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), approved_at timestamptz,
 CHECK(requester<>approver), CHECK((approved_at IS NULL)=(approver IS NULL))
);
CREATE INDEX staff_pending ON staff_approvals(created_at) WHERE approver IS NULL;
