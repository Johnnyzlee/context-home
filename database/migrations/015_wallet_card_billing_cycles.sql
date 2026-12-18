-- Rules are explicitly entered by the Owner; existing dates and labels stay intact.
ALTER TABLE wallet_cards
  ADD COLUMN period_start_day integer CHECK (period_start_day BETWEEN 1 AND 31),
  ADD COLUMN period_end_day integer CHECK (period_end_day BETWEEN 1 AND 31),
  ADD COLUMN period_end_month_offset integer CHECK (period_end_month_offset BETWEEN 0 AND 1),
  ADD COLUMN statement_month_offset integer CHECK (statement_month_offset BETWEEN 0 AND 2),
  ADD CONSTRAINT wallet_card_cycle_complete CHECK (
    (period_start_day IS NULL AND period_end_day IS NULL AND period_end_month_offset IS NULL AND statement_month_offset IS NULL)
    OR (period_start_day IS NOT NULL AND period_end_day IS NOT NULL AND period_end_month_offset IS NOT NULL AND statement_month_offset IS NOT NULL AND usual_statement_day IS NOT NULL)
  ),
  ADD CONSTRAINT wallet_card_cycle_order CHECK (
    (period_end_month_offset <> 0 OR period_start_day <= period_end_day)
    AND statement_month_offset >= period_end_month_offset
    AND (statement_month_offset <> period_end_month_offset OR usual_statement_day >= period_end_day)
  );
ALTER TABLE wallet_cards DROP CONSTRAINT wallet_cards_card_type_check;
ALTER TABLE wallet_cards ADD CONSTRAINT wallet_cards_card_type_check CHECK (card_type IN ('','credit','debit','credit_account'));
