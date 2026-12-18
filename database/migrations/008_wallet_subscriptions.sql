CREATE TABLE wallet_subscriptions (
  id uuid PRIMARY KEY,
  service text NOT NULL CHECK (length(btrim(service)) BETWEEN 1 AND 160),
  plan text NOT NULL DEFAULT '' CHECK (length(plan) <= 160),
  account text NOT NULL DEFAULT '' CHECK (length(account) <= 320),
  amount numeric(14,4),
  currency text,
  billing_interval integer,
  billing_unit text,
  auto_renew boolean NOT NULL,
  date date NOT NULL CHECK (date BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
  payment_method text NOT NULL DEFAULT '' CHECK (length(payment_method) <= 300),
  manage_url text NOT NULL DEFAULT '' CHECK (length(manage_url) <= 2000),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_price_complete CHECK (
    (amount IS NULL AND currency IS NULL AND billing_interval IS NULL AND billing_unit IS NULL)
    OR (amount IS NOT NULL AND amount >= 0 AND currency IS NOT NULL AND currency ~ '^[A-Z]{3}$'
      AND billing_interval IS NOT NULL AND billing_interval BETWEEN 1 AND 999
      AND billing_unit IS NOT NULL AND billing_unit IN ('day','week','month','year'))
  )
);
CREATE INDEX wallet_subscriptions_date_idx ON wallet_subscriptions(date, lower(service), id);
