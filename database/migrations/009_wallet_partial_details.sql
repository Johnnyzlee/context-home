-- Keep known details without inventing renewal settings, dates or prices.
ALTER TABLE wallet_subscriptions
  ALTER COLUMN auto_renew DROP NOT NULL,
  ALTER COLUMN date DROP NOT NULL,
  DROP CONSTRAINT wallet_price_complete,
  ADD CONSTRAINT wallet_amount_currency_pair CHECK (
    (amount IS NULL AND currency IS NULL)
    OR (amount IS NOT NULL AND amount >= 0 AND currency IS NOT NULL AND currency ~ '^[A-Z]{3}$')
  ),
  ADD CONSTRAINT wallet_cycle_pair CHECK (
    (billing_interval IS NULL AND billing_unit IS NULL)
    OR (billing_interval IS NOT NULL AND billing_interval BETWEEN 1 AND 999
      AND billing_unit IS NOT NULL AND billing_unit IN ('day','week','month','year'))
  );
