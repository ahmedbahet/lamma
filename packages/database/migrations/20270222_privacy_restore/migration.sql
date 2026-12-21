-- The development restore unit is public data and its matching media, never privacy_guard.
CREATE SCHEMA privacy_guard;
REVOKE ALL ON SCHEMA privacy_guard FROM PUBLIC;
CREATE TABLE privacy_guard.deletions (
  request_id uuid PRIMARY KEY,
  user_id uuid UNIQUE NOT NULL,
  requested_at timestamptz(3) NOT NULL,
  erase_at timestamptz(3) NOT NULL,
  expedited_by uuid,
  erased_at timestamptz(3),
  CHECK (erase_at >= requested_at AND
    erase_at <= ((requested_at AT TIME ZONE 'UTC') + interval '6 months') AT TIME ZONE 'UTC')
);
INSERT INTO privacy_guard.deletions
  SELECT id, user_id, requested_at, erase_at, expedited_by, erased_at FROM public.account_deletion_requests;

-- A restored public marker cannot authorize itself. Only the protected side can reopen.
CREATE TABLE privacy_guard.control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  lineage text NOT NULL,
  revision bigint NOT NULL DEFAULT 0,
  seal bytea
);
INSERT INTO privacy_guard.control (lineage) VALUES (current_database() || ':' || txid_current()::text);
CREATE TABLE public.privacy_snapshot_marker (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  lineage text NOT NULL,
  revision bigint NOT NULL
);
INSERT INTO public.privacy_snapshot_marker SELECT singleton, lineage, revision FROM privacy_guard.control;
CREATE VIEW privacy_guard.manifest AS
  SELECT sha256(convert_to(coalesce(string_agg(
    concat_ws('|', request_id, user_id, extract(epoch FROM requested_at), extract(epoch FROM erase_at),
              coalesce(expedited_by::text, '-'), coalesce(extract(epoch FROM erased_at)::text, '-')),
    E'\n' ORDER BY request_id), ''), 'UTF8')) AS checksum
  FROM privacy_guard.deletions;
REVOKE ALL ON ALL TABLES IN SCHEMA privacy_guard FROM PUBLIC;
