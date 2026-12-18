-- NULL identifies a profile saved before the location input existed. New forms
-- store an empty string for an explicitly blank location.
ALTER TABLE career_web_applications ADD COLUMN location text CHECK (length(location) <= 300);

ALTER TABLE career_application_progress
  DROP CONSTRAINT career_application_progress_application_notes_check,
  ADD CONSTRAINT application_notes_length CHECK (length(application_notes) <= 23000);

-- Match a complete literal URL in prose or a named link. A longer URL with
-- the same prefix is a separate reference and must not discard the saved URL.
CREATE FUNCTION pg_temp.pipeline_notes_contain_url(notes text, address text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE
  pieces text[] := string_to_array(notes, address);
  i integer;
BEGIN
  FOR i IN 1..cardinality(pieces)-1 LOOP
    IF (pieces[i] = '' OR right(pieces[i],1) ~ '[[:space:](:<：，。；「【]')
       AND (pieces[i+1] = '' OR pieces[i+1] ~ '^[[:space:])>，。；！？：」】]'
            OR pieces[i+1] ~ '^[.,;!?]($|[[:space:]])') THEN
      RETURN true;
    END IF;
  END LOOP;
  RETURN false;
END $$;

WITH additions AS (
  SELECT application_id,
    CASE WHEN deadline IS NOT NULL AND
      NOT (coalesce(application_notes,'') ~ ('(^|[^0-9])' || deadline::text || '([^0-9]|$)'))
      THEN 'Deadline: ' || deadline::text END AS deadline_line,
    CASE WHEN nullif(source_url,'') IS NOT NULL AND
      NOT pg_temp.pipeline_notes_contain_url(coalesce(application_notes,''), source_url)
      THEN 'Source: ' || source_url END AS source_line
  FROM career_web_applications JOIN career_application_progress USING (application_id)
  WHERE deadline IS NOT NULL OR source_url IS NOT NULL
)
UPDATE career_application_progress p SET
  application_notes = CASE WHEN a.deadline_line IS NULL AND a.source_line IS NULL THEN p.application_notes
    ELSE concat_ws(E'\n\n', nullif(p.application_notes,''), concat_ws(E'\n', a.deadline_line, a.source_line)) END,
  revision = revision + 1
FROM additions a WHERE p.application_id = a.application_id;

-- Retain the historical columns for older readers. The new application writes
-- these facts solely as notes, and stale builds cannot repopulate them.
UPDATE career_web_applications SET deadline=NULL, source_url=NULL
WHERE deadline IS NOT NULL OR source_url IS NOT NULL;
ALTER TABLE career_web_applications ADD CONSTRAINT retired_pipeline_fields_empty
  CHECK (deadline IS NULL AND source_url IS NULL);
DROP FUNCTION pg_temp.pipeline_notes_contain_url(text,text);
