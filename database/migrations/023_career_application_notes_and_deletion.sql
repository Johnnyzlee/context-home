ALTER TABLE career_application_progress
  ADD COLUMN application_notes text CHECK (length(application_notes) <= 20000),
  ADD COLUMN deleted boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT deleted_application_has_no_content CHECK (
    NOT deleted OR (current_status = '' AND next_step = '' AND application_notes IS NULL AND history = '[]'::jsonb)
  );
