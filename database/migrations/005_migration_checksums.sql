-- Add verification to the existing filename ledger without changing records.
ALTER TABLE context_home_migrations ADD COLUMN sha256 text
  CHECK (sha256 IS NULL OR sha256 ~ '^[a-f0-9]{64}$');
