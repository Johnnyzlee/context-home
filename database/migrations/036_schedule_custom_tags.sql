-- Keep the original typed tags intact. Reuse names while an entry uses them.
ALTER TABLE schedule_entries
  ADD COLUMN custom_tags text[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT schedule_custom_tags_valid CHECK (
    cardinality(tags) + cardinality(custom_tags) <= 12
    AND coalesce(array_ndims(custom_tags), 1) = 1
    AND array_position(custom_tags, NULL) IS NULL
    AND NOT ('' = ANY(custom_tags))
  );
