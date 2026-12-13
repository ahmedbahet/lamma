ALTER TABLE media_assets ADD COLUMN chat_id uuid REFERENCES conversations(id) ON DELETE SET NULL;
ALTER TABLE media_assets ADD COLUMN chat_only boolean NOT NULL DEFAULT false;
ALTER TABLE media_assets ADD COLUMN video boolean NOT NULL DEFAULT false;
ALTER TABLE media_assets DROP CONSTRAINT media_size;
ALTER TABLE media_assets ADD CONSTRAINT chat_upload_limits CHECK (
  bytes > 0 AND bytes <= CASE WHEN video THEN 52428800 ELSE 15728640 END
  AND (chat_only OR (chat_id IS NULL AND NOT video))
);
CREATE TABLE message_attachments (
  message_id uuid PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL UNIQUE REFERENCES media_assets(id) ON DELETE RESTRICT
);
