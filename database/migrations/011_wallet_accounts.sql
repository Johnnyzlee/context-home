CREATE TABLE wallet_accounts (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  account_number text NOT NULL DEFAULT '' CHECK (length(account_number) <= 320),
  balance numeric(14,4),
  currency text CHECK (currency ~ '^[A-Z]{3}$'),
  balance_checked_on date CHECK (balance_checked_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
  access_type text NOT NULL DEFAULT '' CHECK (access_type IN ('', 'website', 'app', 'wechat')),
  access_value text NOT NULL DEFAULT '' CHECK (length(access_value) <= 2000),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((balance IS NULL AND balance_checked_on IS NULL) OR (balance IS NOT NULL AND currency IS NOT NULL AND balance_checked_on IS NOT NULL)),
  CHECK ((access_type = '' AND access_value = '') OR (access_type <> '' AND length(btrim(access_value)) > 0))
);
CREATE INDEX wallet_accounts_name_idx ON wallet_accounts (lower(name), id);
CREATE TABLE wallet_account_topups (
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES wallet_accounts(id) ON DELETE CASCADE,
  event_date date NOT NULL CHECK (event_date BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
  amount numeric(14,4) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  credited numeric(14,4) CHECK (credited >= 0),
  balance_after numeric(14,4),
  payment_method text NOT NULL DEFAULT '' CHECK (length(payment_method) <= 300),
  receipt_url text NOT NULL DEFAULT '' CHECK (length(receipt_url) <= 2000),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_topups_order_idx ON wallet_account_topups (account_id, event_date DESC, created_at DESC, id DESC);
