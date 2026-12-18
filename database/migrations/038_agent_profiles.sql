-- Existing keys keep their expiry. Only a present digest can represent a live key.
-- A digest without a deadline is explicitly non-expiring.
ALTER TABLE workspace_agents
  DROP CONSTRAINT workspace_agents_check,
  ADD CONSTRAINT agent_expiry_requires_key CHECK (expires_at IS NULL OR key_digest IS NOT NULL),
  ADD COLUMN retired_at timestamptz,
  ADD CONSTRAINT retired_agent_disabled CHECK (retired_at IS NULL OR (NOT enabled AND key_digest IS NULL)),
  ADD COLUMN module_access jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(module_access) = 'object'),
  ADD COLUMN access_point text NOT NULL DEFAULT '' CHECK (char_length(access_point) <= 300),
  ADD COLUMN runtime text NOT NULL DEFAULT '' CHECK (runtime IN ('','local','cloud','hybrid','other')),
  ADD COLUMN host text NOT NULL DEFAULT '' CHECK (char_length(host) <= 160),
  ADD COLUMN connection text NOT NULL DEFAULT '' CHECK (char_length(connection) <= 160),
  ADD COLUMN setup_notes text NOT NULL DEFAULT '' CHECK (char_length(setup_notes) <= 4000);

-- Retain audit associations on a disabled tombstone. A reused name has a new UUID.
DROP INDEX workspace_agents_name;
CREATE UNIQUE INDEX workspace_agents_name ON workspace_agents(environment,lower(name)) WHERE retired_at IS NULL;

-- Keep legacy receipts scoped to Schedule. Request identifiers remain unique
-- per agent across all resources, including after a change of permissions.
ALTER TABLE agent_requests ADD COLUMN resource text NOT NULL DEFAULT 'schedules'
  CHECK (resource ~ '^[a-z]+(/[a-z]+)?$');
