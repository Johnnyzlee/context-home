-- Statement labels, spending periods, issue dates and payment deadlines are
-- independent. Existing records remain unknown; no dates are inferred.
ALTER TABLE wallet_cards
 ADD COLUMN usual_statement_day integer CHECK (usual_statement_day BETWEEN 1 AND 31);

ALTER TABLE wallet_card_bills
 ADD COLUMN period_starts_on date CHECK (period_starts_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 ADD COLUMN period_ends_on date CHECK (period_ends_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 ADD COLUMN issued_on date CHECK (issued_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
 ADD CONSTRAINT wallet_card_bill_period_order CHECK (
   period_starts_on IS NULL OR period_ends_on IS NULL OR period_starts_on <= period_ends_on
 );
