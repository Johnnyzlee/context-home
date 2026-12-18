-- Loyalty balances are observations in program-specific units.
CREATE TABLE wallet_memberships (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  member_number text NOT NULL DEFAULT '' CHECK (length(member_number) <= 320),
  tier text NOT NULL DEFAULT '' CHECK (length(tier) <= 100),
  tier_ends_on date,
  points numeric(18, 4) CHECK (points >= 0 AND points <> 'NaN'::numeric),
  unit text NOT NULL DEFAULT '' CHECK (length(unit) <= 60),
  checked_on date,
  next_expiry date,
  manage_url text NOT NULL DEFAULT '' CHECK (length(manage_url) <= 2000),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 5000),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_memberships_name_idx ON wallet_memberships(lower(name), id);

ALTER TABLE wallet_card_benefits
  ADD COLUMN membership_id uuid REFERENCES wallet_memberships(id) ON DELETE SET NULL,
  DROP CONSTRAINT wallet_benefit_one_account,
  ADD CONSTRAINT wallet_benefit_one_account CHECK (num_nonnulls(card_id, account_id, membership_id) <= 1);
CREATE INDEX wallet_benefits_membership_idx ON wallet_card_benefits(membership_id);
