-- Independent Owner directory. Declare constraints explicitly so restoration
-- does not depend on the names of constraints in the original directories.
CREATE TABLE others_companies (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 300),
  locations text[] NOT NULL DEFAULT '{}',
  roles text[] NOT NULL DEFAULT '{}',
  website text NOT NULL DEFAULT '' CHECK (length(website) <= 2000),
  careers_url text NOT NULL DEFAULT '' CHECK (length(careers_url) <= 2000),
  summary text NOT NULL DEFAULT '' CHECK (length(summary) <= 10000),
  full_time text NOT NULL DEFAULT '' CHECK (length(full_time) <= 4000),
  internship text NOT NULL DEFAULT '' CHECK (length(internship) <= 4000),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 4000),
  record text NOT NULL DEFAULT '' CHECK (length(record) <= 4000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cardinality(locations) <= 20 AND cardinality(roles) <= 20)
);
CREATE UNIQUE INDEX others_companies_name ON others_companies (lower(name));
CREATE INDEX others_companies_updated ON others_companies (updated_at DESC, id DESC);

-- statement-breakpoint

CREATE TABLE others_materials (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES others_companies(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 20000),
  kind text NOT NULL DEFAULT 'unsorted' CHECK (kind IN ('unsorted','official','experience','reflection')),
  topic text NOT NULL DEFAULT 'general' CHECK (topic IN ('general','recruiting','compensation','interview','preparation')),
  source_url text NOT NULL DEFAULT '' CHECK (length(source_url) <= 2000),
  source_context text NOT NULL DEFAULT '' CHECK (length(source_context) <= 300),
  source_date date,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_date IS NULL OR source_date BETWEEN '1900-01-01' AND '2100-12-31')
);
CREATE INDEX others_materials_company ON others_materials (company_id, created_at DESC, id DESC);

-- statement-breakpoint

CREATE TABLE others_positions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES others_companies(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 180),
  locations text[] NOT NULL DEFAULT '{}' CHECK (cardinality(locations) <= 20),
  track text NOT NULL CHECK (track IN ('summer','intern','off-cycle','winter','full-time')),
  start_year integer CHECK (start_year BETWEEN 1900 AND 2100),
  status text NOT NULL CHECK (status IN ('listed','check','closed','watch')),
  eligibility text NOT NULL DEFAULT '' CHECK (length(eligibility) <= 500),
  apply_url text NOT NULL DEFAULT '' CHECK (length(apply_url) <= 2000),
  apply_method text NOT NULL DEFAULT '' CHECK (length(apply_method) <= 500),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 10000),
  source_url text NOT NULL DEFAULT '' CHECK (length(source_url) <= 2000),
  checked_on date CHECK (checked_on BETWEEN '1900-01-01' AND '2100-12-31'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX others_position_identity ON others_positions
  (company_id, lower(title), track, coalesce(start_year,0), locations);
