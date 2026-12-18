-- A snapshot can move from Production to Test. Credentials and management
-- queries are always bound to the environment that created the identity.
CREATE TABLE workspace_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('development','preview','production')),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  enabled boolean NOT NULL DEFAULT true,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  policy jsonb NOT NULL CHECK (jsonb_typeof(policy) = 'object'),
  key_digest text UNIQUE CHECK (key_digest ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz,
  CHECK ((key_digest IS NULL) = (expires_at IS NULL))
);
CREATE UNIQUE INDEX workspace_agents_name ON workspace_agents(environment,lower(name));

-- The same key cannot reapply a write, even after an Owner deletes its target.
-- Retain the proposal only until a decision or invalidation.
CREATE TABLE agent_requests (
  agent_id uuid NOT NULL REFERENCES workspace_agents(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  operation text NOT NULL CHECK (operation IN ('create','update')),
  entry_id text NOT NULL,
  state text NOT NULL CHECK (state IN ('pending','applied','rejected','cancelled')),
  proposal jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (agent_id,request_id),
  CHECK ((state='pending') = (proposal IS NOT NULL))
);
CREATE INDEX agent_pending ON agent_requests(agent_id,created_at) WHERE state='pending';
CREATE UNIQUE INDEX agent_created_entry ON agent_requests(entry_id)
  WHERE operation='create' AND state='applied';

-- No keys, contents, raw HTTP parameters or error messages.
CREATE TABLE agent_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES workspace_agents(id) ON DELETE CASCADE,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor text NOT NULL CHECK (actor IN ('agent','owner')),
  action text NOT NULL,
  result text NOT NULL,
  request_id uuid,
  fields text[] NOT NULL DEFAULT '{}',
  read_refs text[] NOT NULL DEFAULT '{}',
  item_count integer
);
CREATE INDEX agent_activity_recent ON agent_activity(agent_id,occurred_at DESC,id DESC);
