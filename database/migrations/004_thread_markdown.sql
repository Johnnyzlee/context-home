-- Existing records and writes from the previous deployment remain plain text.
-- The Markdown-aware application explicitly supplies the format on new writes.
ALTER TABLE workspace_threads ADD COLUMN content_format text NOT NULL DEFAULT 'plain'
  CHECK (content_format IN ('plain', 'markdown'));

-- statement-breakpoint

ALTER TABLE thread_events ADD COLUMN content_format text NOT NULL DEFAULT 'plain'
  CHECK (content_format IN ('plain', 'markdown'));

-- statement-breakpoint

ALTER TABLE thread_comments ADD COLUMN content_format text NOT NULL DEFAULT 'plain'
  CHECK (content_format IN ('plain', 'markdown'));
