ALTER TABLE wallet_memberships
  ADD COLUMN category text NOT NULL DEFAULT '' CHECK (length(category) <= 60);
