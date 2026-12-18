-- The one-time importer reads the private registry separately. No personal data in SQL.
CREATE TABLE schedule_entries (
  id text PRIMARY KEY CHECK (char_length(id) <= 200 AND id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text NOT NULL CHECK (kind IN ('one-off','recurring')),
  position bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  title text NOT NULL CHECK (btrim(title) <> ''),
  event_date date,
  original_month date CHECK (extract(day FROM original_month) = 1),
  estimate text NOT NULL DEFAULT '',
  starts_on date,
  ends_on date,
  time_text text,
  location text,
  note text,
  note_format text NOT NULL DEFAULT 'plain' CHECK (note_format IN ('plain','markdown')),
  tags text[] NOT NULL CHECK (tags <@ ARRAY['personal','ddl','research','course']),
  language text CHECK (language = 'zh-CN'),
  weekdays text[] CHECK (weekdays <@ ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday']),
  status text CHECK (status IN ('confirmed','trial')),
  instructor text,
  section text,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(kind,id),
  CHECK (CASE WHEN kind = 'recurring' THEN
    event_date IS NULL AND original_month IS NULL AND estimate = '' AND
    weekdays IS NOT NULL AND cardinality(weekdays) > 0 AND status IS NOT NULL AND
    time_text IS NOT NULL AND btrim(time_text) <> '' AND
    (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on)
  ELSE
    starts_on IS NULL AND status IS NULL AND weekdays IS NULL AND instructor IS NULL AND section IS NULL AND
    (ends_on IS NULL OR (event_date IS NOT NULL AND event_date <= ends_on))
  END)
);

CREATE TABLE schedule_links (
  entry_id text NOT NULL REFERENCES schedule_entries(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  label text NOT NULL CHECK (btrim(label) <> ''),
  href text NOT NULL CHECK (href ~* '^https?://'),
  PRIMARY KEY (entry_id, position)
);

-- Existing rows are verified against the source before the importer commits.
ALTER TABLE schedule_manual_completions ADD CONSTRAINT schedule_completion_parent
  FOREIGN KEY(entry_kind, entry_id) REFERENCES schedule_entries(kind,id) ON DELETE CASCADE NOT VALID;

-- One opaque key per successful creation prevents replay after deletion. No content history.
CREATE TABLE schedule_creation_keys (request_id uuid PRIMARY KEY);
CREATE TABLE schedule_import (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  source_digest text NOT NULL CHECK (source_digest ~ '^[a-f0-9]{64}$'),
  imported_at timestamptz NOT NULL DEFAULT now()
);

-- Reject stale browser writes after the switch, including requests from an older build.
CREATE FUNCTION protect_schedule_timing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM schedule_import) THEN RAISE EXCEPTION 'schedule-editor-retired'; END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER protect_schedule_timing BEFORE INSERT OR UPDATE OR DELETE ON schedule_pending_dates
  FOR EACH STATEMENT EXECUTE FUNCTION protect_schedule_timing();
