-- The source registries are imported separately, never embedded in a migration.
CREATE TABLE planning_records (
  kind text NOT NULL CHECK (kind IN ('one-off','recurring','document','opportunity','activity')),
  entry_id text NOT NULL CHECK (entry_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position bigint GENERATED ALWAYS AS IDENTITY,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND payload ? 'id'
    AND jsonb_typeof(payload->'id')='string' AND payload->>'id'=entry_id),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, entry_id)
);
CREATE UNIQUE INDEX planning_schedule_id ON planning_records(entry_id)
  WHERE kind IN ('one-off','recurring');
CREATE INDEX planning_order ON planning_records(kind,position);

-- statement-breakpoint

-- Written last inside the verified import transaction. Absence disables the editor.
CREATE TABLE planning_import (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  source_digest text NOT NULL CHECK (source_digest ~ '^[a-f0-9]{64}$'),
  record_count integer NOT NULL CHECK (record_count > 0),
  imported_at timestamptz NOT NULL DEFAULT now()
);
