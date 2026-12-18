-- Keep the original identity and creation receipt. Registry applications gain a
-- details row only on an explicit Owner save, with no web creation receipt.
ALTER TABLE career_web_applications
  DROP CONSTRAINT career_web_applications_application_id_check,
  DROP CONSTRAINT career_web_applications_track_check,
  ALTER COLUMN creation_hash DROP NOT NULL;

UPDATE career_web_applications SET track = CASE track
  WHEN 'internship' THEN 'Internship' WHEN 'full-time' THEN 'Full-time' END;

ALTER TABLE career_web_applications
  ADD CONSTRAINT application_track_text CHECK (length(trim(track)) BETWEEN 1 AND 300),
  ADD CONSTRAINT application_details_origin CHECK (
    (creation_hash IS NOT NULL AND application_id ~ '^web-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
    OR (creation_hash IS NULL AND application_id NOT LIKE 'web-%')
  );

-- Merge only histories that used the retired input. Preserve all other keys,
-- existing order, literal whitespace and the complete contents of both fields.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM career_application_progress,
    LATERAL jsonb_array_elements(history) AS entries(item)
    WHERE item ? 'notes' AND (jsonb_typeof(item->'notes') IS DISTINCT FROM 'string'
      OR jsonb_typeof(item->'description') IS DISTINCT FROM 'string')) THEN
    RAISE EXCEPTION 'application-history-review-required';
  END IF;
END $$;

UPDATE career_application_progress p SET history = (
  SELECT jsonb_agg(
    CASE WHEN item ? 'notes' THEN
      jsonb_set(item - 'notes', '{description}', to_jsonb((item->>'description') ||
        CASE WHEN item->>'notes' <> '' THEN E'\n\n' || (item->>'notes') ELSE '' END))
    ELSE item END ORDER BY ord)
  FROM jsonb_array_elements(p.history) WITH ORDINALITY AS rows(item, ord)
), revision = revision + 1
WHERE jsonb_path_exists(history, '$[*].notes');

ALTER TABLE career_application_progress ADD CONSTRAINT application_update_body_only
  CHECK (NOT jsonb_path_exists(history, '$[*].notes'));
