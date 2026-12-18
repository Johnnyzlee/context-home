CREATE TABLE career_web_applications (
  application_id text PRIMARY KEY REFERENCES career_application_progress(application_id) ON DELETE CASCADE
    CHECK (application_id ~ '^web-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  organization text NOT NULL CHECK (length(trim(organization)) BETWEEN 1 AND 300),
  role_title text NOT NULL CHECK (length(trim(role_title)) BETWEEN 1 AND 300),
  track text NOT NULL CHECK (track IN ('full-time', 'internship')),
  deadline date,
  source_url text,
  creation_hash text NOT NULL CHECK (creation_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
