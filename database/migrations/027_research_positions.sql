-- Independently editable jobs. No inference from the legacy free-text columns.
CREATE TABLE quant_positions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES quant_companies(id) ON DELETE CASCADE,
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
CREATE UNIQUE INDEX quant_position_identity ON quant_positions
  (company_id, lower(title), track, coalesce(start_year,0), locations);

-- LIKE copies checks, defaults and indexes, but foreign keys must be explicit.
CREATE TABLE crypto_positions (LIKE quant_positions INCLUDING ALL);
ALTER TABLE crypto_positions ADD FOREIGN KEY (company_id) REFERENCES crypto_companies(id) ON DELETE CASCADE;
CREATE TABLE ai_positions (LIKE quant_positions INCLUDING ALL);
ALTER TABLE ai_positions ADD FOREIGN KEY (company_id) REFERENCES ai_companies(id) ON DELETE CASCADE;
