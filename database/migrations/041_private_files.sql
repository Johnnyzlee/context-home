-- Binary attachments live outside the web root, never in a public URL.
CREATE TABLE private_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('development','preview','production')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 140),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 200),
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 3145728),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX private_files_recent ON private_files(environment, created_at DESC);

-- Every management change, including key rotation, advances agent.revision.
-- A new key never inherits an earlier temporary download.
CREATE TABLE file_grants (
  file_id uuid NOT NULL REFERENCES private_files(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES workspace_agents(id) ON DELETE CASCADE,
  agent_revision integer NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (file_id, agent_id)
);
CREATE INDEX file_grants_agent ON file_grants(agent_id, expires_at);
