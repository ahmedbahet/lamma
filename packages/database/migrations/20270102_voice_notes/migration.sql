ALTER TABLE media_assets ADD COLUMN voice boolean NOT NULL DEFAULT false;
ALTER TABLE media_assets ADD COLUMN waveform integer[] NOT NULL DEFAULT '{}';
ALTER TABLE media_assets DROP CONSTRAINT chat_upload_limits;
ALTER TABLE media_assets ADD CONSTRAINT chat_upload_limits CHECK (
  bytes > 0 AND bytes <= CASE WHEN video THEN 52428800 WHEN voice THEN 12582912 ELSE 15728640 END
  AND (chat_only OR (chat_id IS NULL AND NOT video AND NOT voice))
  AND NOT (video AND voice)
  AND (cardinality(waveform) = 0 OR (voice AND cardinality(waveform) = 32))
);
