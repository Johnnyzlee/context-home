-- Keep existing responsibility text and allow older forms to omit the new field.
ALTER TABLE quant_positions ADD COLUMN about text NOT NULL DEFAULT '' CHECK (length(about) <= 10000);
ALTER TABLE ai_positions ADD COLUMN about text NOT NULL DEFAULT '' CHECK (length(about) <= 10000);
ALTER TABLE crypto_positions ADD COLUMN about text NOT NULL DEFAULT '' CHECK (length(about) <= 10000);
ALTER TABLE others_positions ADD COLUMN about text NOT NULL DEFAULT '' CHECK (length(about) <= 10000);
