CREATE TABLE IF NOT EXISTS schedule_manual_completions (
  entry_kind text NOT NULL CHECK (entry_kind IN ('one-off', 'recurring')),
  entry_id text NOT NULL CHECK (entry_id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (entry_kind, entry_id)
);

-- statement-breakpoint

CREATE INDEX IF NOT EXISTS schedule_manual_completions_time_idx
  ON schedule_manual_completions (completed_at DESC, entry_kind, entry_id);
