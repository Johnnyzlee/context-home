-- Independent of registry stage and the Owner's free-text status.
ALTER TABLE career_application_progress
  ADD COLUMN passed boolean NOT NULL DEFAULT false;
