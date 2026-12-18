-- Keep 019 readable by the running Preview during the rollout. If an older
-- editor archived anything, stop for review without changing any record.
ALTER TABLE planning_records ADD CONSTRAINT planning_no_archive CHECK (archived_at IS NULL);

-- statement-breakpoint

-- A one-way identity check distinguishes intentional deletions from missing
-- imports and prevents an old create request from bringing a record back.
CREATE TABLE planning_deleted_keys (
  fingerprint bytea PRIMARY KEY CHECK (octet_length(fingerprint) = 32)
);

-- statement-breakpoint

-- Called only by DELETE ... RETURNING after the matching row is locked.
-- A volatile function gets a fresh snapshot for the completion cleanup even
-- if this delete waited for a concurrent Mark completed transaction.
CREATE FUNCTION record_planning_deletion(deleted_kind text, deleted_id text)
RETURNS text LANGUAGE plpgsql VOLATILE AS $$
BEGIN
  INSERT INTO planning_deleted_keys(fingerprint)
    VALUES (sha256(convert_to(deleted_kind || ':' || deleted_id, 'UTF8')));
  IF deleted_kind IN ('one-off', 'recurring') THEN
    DELETE FROM schedule_manual_completions
      WHERE entry_kind = deleted_kind AND entry_id = deleted_id;
  END IF;
  RETURN deleted_id;
END;
$$;
