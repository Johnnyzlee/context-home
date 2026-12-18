-- Registry reminders store timing overrides only. New reminders own a title.
CREATE TABLE schedule_pending_dates (
  entry_id text PRIMARY KEY CHECK (char_length(entry_id) <= 200 AND entry_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text,
  estimate text NOT NULL DEFAULT '' CHECK (char_length(estimate) <= 200),
  confirmed_on date CHECK (confirmed_on BETWEEN DATE '1000-01-01' AND DATE '9999-12-31'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((title IS NULL AND entry_id NOT LIKE 'pending-web-%') OR
         (title IS NOT NULL AND char_length(btrim(title)) BETWEEN 1 AND 240
          AND entry_id ~ '^pending-web-[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'))
);
