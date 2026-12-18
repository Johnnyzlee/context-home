-- Minimal card identity only. No full card numbers, security codes or credentials.
CREATE TABLE wallet_cards (
 id uuid PRIMARY KEY,
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
 issuer text NOT NULL DEFAULT '' CHECK (length(issuer) <= 160),
 region text NOT NULL DEFAULT '' CHECK (region IN ('','hk','mainland','other')),
 card_type text NOT NULL DEFAULT '' CHECK (card_type IN ('','credit','debit')),
 last_four text NOT NULL DEFAULT '' CHECK (last_four = '' OR last_four ~ '^[0-9]{4}$'),
 currency text CHECK (currency ~ '^[A-Z]{3}$'),
 usual_due_day integer CHECK (usual_due_day BETWEEN 1 AND 31),
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
 access_type text NOT NULL DEFAULT '' CHECK (access_type IN ('','website','app','other')),
 access_value text NOT NULL DEFAULT '' CHECK (length(access_value) <= 2000),
 access_notes text NOT NULL DEFAULT '' CHECK (length(access_notes) <= 2000),
 notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((access_type = '' AND access_value = '') OR (access_type <> '' AND length(btrim(access_value)) > 0))
);
CREATE INDEX wallet_cards_name_idx ON wallet_cards (lower(name),id);
CREATE TABLE wallet_card_bills (
 id uuid PRIMARY KEY, card_id uuid NOT NULL REFERENCES wallet_cards(id) ON DELETE CASCADE,
 bill_month text NOT NULL CHECK (bill_month ~ '^(19[0-9]{2}|20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'),
 due_on date CHECK (due_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 amount numeric(14,4) CHECK (amount >= 0), currency text CHECK (currency ~ '^[A-Z]{3}$'),
 notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((amount IS NULL) = (currency IS NULL))
);
CREATE INDEX wallet_card_bills_order_idx ON wallet_card_bills (card_id,bill_month DESC,id);
CREATE INDEX wallet_card_bills_due_idx ON wallet_card_bills (due_on,id);
CREATE TABLE wallet_card_repayments (
 id uuid PRIMARY KEY, bill_id uuid NOT NULL REFERENCES wallet_card_bills(id) ON DELETE CASCADE,
 paid_on date NOT NULL CHECK (paid_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 amount numeric(14,4) NOT NULL CHECK (amount > 0),
 notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_card_repayments_order_idx ON wallet_card_repayments (bill_id,paid_on DESC,created_at DESC,id);
CREATE TABLE wallet_card_benefits (
 id uuid PRIMARY KEY, card_id uuid NOT NULL REFERENCES wallet_cards(id) ON DELETE CASCADE,
 title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
 rules text NOT NULL DEFAULT '' CHECK (length(rules) <= 10000),
 validity text NOT NULL DEFAULT '' CHECK (validity IN ('','permanent','limited')),
 starts_on date CHECK (starts_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 ends_on date CHECK (ends_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 registration text NOT NULL DEFAULT '' CHECK (registration IN ('','unnecessary','registered','pending')),
 register_by date CHECK (register_by BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 registered_on date CHECK (registered_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 source_url text NOT NULL DEFAULT '' CHECK (length(source_url) <= 2000),
 notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on),
 CHECK (validity <> 'permanent' OR ends_on IS NULL),
 CHECK (registered_on IS NULL OR registration = 'registered'),
 CHECK (registration <> 'unnecessary' OR register_by IS NULL)
);
CREATE INDEX wallet_card_benefits_order_idx ON wallet_card_benefits (card_id,ends_on,id);
