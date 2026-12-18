CREATE TABLE wallet_subscription_history (
  id uuid PRIMARY KEY,
  subscription_id uuid NOT NULL REFERENCES wallet_subscriptions(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  event_date date CHECK (event_date BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
  amount numeric(14,4),
  currency text,
  email_url text NOT NULL DEFAULT '' CHECK (length(email_url) <= 2000),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_history_amount_currency_pair CHECK (
    (amount IS NULL AND currency IS NULL)
    OR (amount IS NOT NULL AND amount >= 0 AND currency IS NOT NULL AND currency ~ '^[A-Z]{3}$')
  )
);
CREATE INDEX wallet_history_order_idx ON wallet_subscription_history
  (subscription_id, event_date DESC NULLS LAST, created_at DESC, id DESC);
