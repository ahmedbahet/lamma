ALTER TABLE enforcement_actions ADD COLUMN reversed_at TIMESTAMPTZ(3);

ALTER TABLE moderation_decisions DROP CONSTRAINT moderation_decisions_outcome_check;
ALTER TABLE moderation_decisions ADD CONSTRAINT moderation_decisions_outcome_check CHECK (
    outcome IN ('DISMISS','WARN','REMOVE_CONTENT','RESTRICT','SUSPEND','REMOVE_ACCOUNT','ESCALATE','OVERTURN')
);
