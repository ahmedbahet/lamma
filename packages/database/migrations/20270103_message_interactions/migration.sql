ALTER TABLE messages ADD COLUMN interactive_kind text;
ALTER TABLE messages ADD COLUMN interactive_target_id uuid;
ALTER TABLE messages ADD CONSTRAINT messages_interactive_shape CHECK (
  ((interactive_kind IS NULL AND interactive_target_id IS NULL)
  OR (deleted_at IS NULL AND (
    (interactive_kind IN ('gameInvitation', 'storyReply') AND interactive_target_id IS NOT NULL)
    OR (interactive_kind = 'virtualGift' AND interactive_target_id IS NULL)
  ))) IS TRUE
);
