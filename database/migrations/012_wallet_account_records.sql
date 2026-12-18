-- Preserve existing recharge rows, IDs and legacy paths; extend their meaning.
ALTER TABLE wallet_account_topups
  ADD COLUMN record_type text NOT NULL DEFAULT 'topup'
    CHECK (record_type IN ('topup','check','spending','other')),
  ADD COLUMN description text NOT NULL DEFAULT '' CHECK (length(description) <= 160),
  ALTER COLUMN amount DROP NOT NULL,
  ALTER COLUMN currency DROP NOT NULL;
ALTER TABLE wallet_account_topups ADD CONSTRAINT wallet_account_record_fields CHECK (
  (record_type NOT IN ('topup','spending') OR (amount IS NOT NULL AND currency IS NOT NULL))
  AND (record_type <> 'check' OR (amount IS NULL AND balance_after IS NOT NULL AND currency IS NOT NULL))
  AND (record_type = 'topup' OR credited IS NULL)
  AND (record_type <> 'other' OR length(btrim(description)) > 0)
  AND (currency IS NOT NULL OR (amount IS NULL AND credited IS NULL AND balance_after IS NULL))
);
