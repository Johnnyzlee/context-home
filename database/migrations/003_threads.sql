CREATE TABLE workspace_threads (
  id uuid PRIMARY KEY,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 5000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'waiting', 'on-hold', 'closed')),
  review_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  CHECK (review_on IS NULL OR status = 'on-hold')
);

-- statement-breakpoint

CREATE INDEX workspace_threads_recent_idx ON workspace_threads (updated_at DESC, id DESC);

-- statement-breakpoint

CREATE INDEX workspace_threads_review_idx ON workspace_threads (review_on) WHERE status = 'on-hold';

-- statement-breakpoint

CREATE TABLE thread_events (
  id uuid PRIMARY KEY,
  thread_id uuid NOT NULL REFERENCES workspace_threads(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'update' CHECK (kind IN ('update', 'reflection', 'email', 'status')),
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 160),
  event_date date,
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 20000),
  from_status text,
  to_status text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  CHECK (
    (kind <> 'status' AND char_length(btrim(body)) >= 1 AND from_status IS NULL AND to_status IS NULL)
    OR
    (kind = 'status' AND from_status IN ('active', 'waiting', 'on-hold', 'closed')
      AND to_status IN ('active', 'waiting', 'on-hold', 'closed')
      AND from_status IS NOT NULL AND to_status IS NOT NULL AND from_status <> to_status
      AND event_date IS NULL)
  )
);

-- statement-breakpoint

CREATE INDEX thread_events_order_idx ON thread_events (thread_id, created_at DESC, id DESC);

-- statement-breakpoint

CREATE TABLE thread_comments (
  id uuid PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES thread_events(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);

-- statement-breakpoint

CREATE INDEX thread_comments_order_idx ON thread_comments (event_id, created_at ASC, id ASC);

-- statement-breakpoint

CREATE TABLE thread_tags (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 30)
);

-- statement-breakpoint

CREATE UNIQUE INDEX thread_tags_name_idx ON thread_tags (lower(name));

-- statement-breakpoint

CREATE TABLE thread_tag_assignments (
  thread_id uuid NOT NULL REFERENCES workspace_threads(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES thread_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (thread_id, tag_id)
);

-- statement-breakpoint

CREATE INDEX thread_tag_assignments_tag_idx ON thread_tag_assignments (tag_id, thread_id);
