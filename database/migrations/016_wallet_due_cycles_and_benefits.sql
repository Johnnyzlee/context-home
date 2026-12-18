-- No inferred due rules; existing bill dates remain snapshots.
ALTER TABLE wallet_cards
  ADD COLUMN due_month_offset integer CHECK (due_month_offset BETWEEN 0 AND 2),
  ADD CONSTRAINT wallet_card_due_cycle CHECK (due_month_offset IS NULL OR usual_due_day IS NOT NULL),
  ADD CONSTRAINT wallet_card_due_order CHECK (due_month_offset IS NULL OR statement_month_offset IS NULL OR
    due_month_offset > statement_month_offset OR
    (due_month_offset = statement_month_offset AND usual_due_day >= usual_statement_day));

-- Keep IDs and legacy table/paths compatible while making benefits independent.
ALTER TABLE wallet_card_benefits
  ALTER COLUMN card_id DROP NOT NULL,
  DROP CONSTRAINT wallet_card_benefits_card_id_fkey,
  ADD CONSTRAINT wallet_card_benefits_card_id_fkey FOREIGN KEY (card_id) REFERENCES wallet_cards(id) ON DELETE SET NULL,
  ADD COLUMN account_id uuid REFERENCES wallet_accounts(id) ON DELETE SET NULL,
  ADD COLUMN provider_name text NOT NULL DEFAULT '' CHECK (length(provider_name) <= 160),
  ADD CONSTRAINT wallet_benefit_one_account CHECK (card_id IS NULL OR account_id IS NULL);
CREATE INDEX wallet_benefits_account_idx ON wallet_card_benefits(account_id);
