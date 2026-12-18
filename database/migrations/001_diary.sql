CREATE TABLE IF NOT EXISTS diary_entries (
  id uuid PRIMARY KEY,
  diary_date date NOT NULL UNIQUE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 20000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);

-- statement-breakpoint

CREATE INDEX IF NOT EXISTS diary_entries_sort_idx
  ON diary_entries (diary_date DESC, created_at DESC, id DESC);

-- statement-breakpoint

CREATE TABLE IF NOT EXISTS diary_messages (
  id uuid PRIMARY KEY,
  entry_id uuid NOT NULL REFERENCES diary_entries(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);

-- statement-breakpoint

CREATE INDEX IF NOT EXISTS diary_messages_entry_time_idx
  ON diary_messages (entry_id, created_at ASC, id ASC);
