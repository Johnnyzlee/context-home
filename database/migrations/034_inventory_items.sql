-- Physical items only. Empty optional fields mean unknown.
CREATE TABLE inventory_items (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  category text NOT NULL DEFAULT '' CHECK (category = btrim(category) AND length(category) <= 80),
  brand text NOT NULL DEFAULT '' CHECK (length(brand) <= 120),
  model text NOT NULL DEFAULT '' CHECK (length(model) <= 240),
  location text NOT NULL DEFAULT '' CHECK (length(location) <= 200),
  specifications text NOT NULL DEFAULT '' CHECK (length(specifications) <= 5000),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_items_name_idx ON inventory_items(lower(name), id);
