-- This distribution starts with an empty planning registry.
LOCK TABLE planning_records, planning_import, planning_deleted_keys IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM planning_deleted_keys)
     OR EXISTS (SELECT 1 FROM planning_import) OR EXISTS (SELECT 1 FROM planning_records)
  THEN RAISE EXCEPTION 'legacy-planning-review-required';
  END IF;
END $$;
-- statement-breakpoint
CREATE FUNCTION reject_legacy_planning_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'legacy-planning-editor-retired';
END $$;
CREATE TRIGGER legacy_planning_read_only BEFORE INSERT OR UPDATE OR DELETE ON planning_records
  FOR EACH STATEMENT EXECUTE FUNCTION reject_legacy_planning_write();
-- statement-breakpoint
CREATE TABLE career_application_progress (
  application_id text PRIMARY KEY CHECK (application_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  current_status text NOT NULL,
  next_step text NOT NULL,
  history jsonb NOT NULL CHECK (jsonb_typeof(history)='array'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision>0)
);
