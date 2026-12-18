-- Legacy events and Owner decisions have no HTTP metadata. Older builds
-- can still append them during promotion or after a code rollback.
ALTER TABLE agent_activity
  ADD COLUMN http_method text CHECK (http_method IN ('GET','HEAD','POST','PATCH','PUT','DELETE')),
  ADD COLUMN http_status smallint CHECK (http_status BETWEEN 100 AND 599),
  ADD COLUMN request_url text CHECK (char_length(request_url) BETWEEN 1 AND 512),
  ADD COLUMN url_redacted boolean,
  ADD CONSTRAINT agent_activity_http_metadata CHECK (
    (http_method IS NULL AND http_status IS NULL AND request_url IS NULL
      AND url_redacted IS NULL)
    OR (actor = 'agent' AND http_method IS NOT NULL AND http_status IS NOT NULL
      AND request_url IS NOT NULL AND url_redacted IS NOT NULL)
  );
