-- One opaque key per form submission. A receipt and its insert commit together.
-- Keep receipts after a deletion so a delayed retry cannot resurrect the record.
CREATE TABLE wallet_creation_receipts (
  request_id uuid PRIMARY KEY,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  record_id uuid NOT NULL
);

-- statement-breakpoint

CREATE FUNCTION record_wallet_creation(request_key uuid, digest text, saved_id uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO wallet_creation_receipts(request_id, fingerprint, record_id)
    VALUES(request_key, digest, saved_id);
  RETURN saved_id;
END
$$;
