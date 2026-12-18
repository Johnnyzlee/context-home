-- Dates and links are value objects edited together under the item's revision.
-- Expiry is derived on read. Only explicit archiving writes a timestamp.
CREATE TABLE radar_items (
  id uuid PRIMARY KEY,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 240),
  category text NOT NULL DEFAULT '' CHECK (length(category) <= 80),
  location text NOT NULL DEFAULT '' CHECK (length(location) <= 240),
  tags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 12),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 20000),
  links jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(links) = 'array' AND jsonb_array_length(links) <= 20),
  dates jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(dates) = 'array' AND jsonb_array_length(dates) <= 40),
  expiration text NOT NULL DEFAULT 'last',
  archived_at timestamptz,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expiration IN ('last', 'never') OR dates @> jsonb_build_array(jsonb_build_object('id', expiration)))
);
