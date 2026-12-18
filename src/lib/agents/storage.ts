import "server-only";
import { createHash } from "node:crypto";
import { Client } from "@neondatabase/serverless";
import { databaseConnection, siteEnvironment } from "@/lib/database-config";
import { AccessError, check, validatePolicy, type Policy } from "@/lib/agents/policy";
import { moduleAccess, type ModuleAccess } from "@/lib/agents/modules";

export type Database = Pick<Client, "query">;
export type Agent = {
  id: string;
  name: string;
  revision: number;
  enabled: boolean;
  policy: Policy;
  module_access: ModuleAccess;
  has_key: boolean;
  shared_files: boolean;
  expires_at: Date | null;
  active: boolean;
  pending: number;
  last_active: Date | null;
};
export type Activity = {
  actor: "owner" | "agent";
  action: string;
  result: string;
  request_id?: string | null;
  item_count?: number;
  fields?: string[];
  read_refs?: string[];
};
export type ActivityHttp = {
  method: string;
  status: number;
  url: string;
  redacted: boolean;
};

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export function environment() {
  const value = siteEnvironment();
  check(value, 503, "unavailable");
  return value;
}

// Each operation owns a short transaction. A locked identity serializes
// revocation, approvals, policy edits, retries and calls with the same key.
export async function transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
  const url = databaseConnection();
  check(url, 503, "unavailable");
  if (url === "memory:demo") {
    try {
      const { demoDatabase } = await import("@/lib/demo");
      const memory = await demoDatabase();
      return await memory.transaction((tx) => work(tx as unknown as Database));
    } catch (error) {
      if (error instanceof AccessError) throw error;
      throw new AccessError(503, "unavailable");
    }
  }
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 6000 });
  client.on("error", () => {});
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '8s'");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error instanceof AccessError) throw error;
    throw new AccessError(503, "unavailable");
  } finally {
    await client.end().catch(() => {});
  }
}

export const agentColumns = `a.id,a.name,a.enabled,a.revision,a.policy,a.module_access,a.expires_at,
  a.key_digest IS NOT NULL AS has_key,
  EXISTS(SELECT 1 FROM file_grants g JOIN private_files f ON f.id=g.file_id
    WHERE g.agent_id=a.id AND g.agent_revision=a.revision AND f.environment=a.environment
      AND g.expires_at>clock_timestamp()) AS shared_files,
  a.enabled AND a.key_digest IS NOT NULL AND (a.expires_at IS NULL OR a.expires_at>clock_timestamp()) AS active,
  (SELECT count(*)::int FROM agent_requests WHERE agent_id=a.id AND state='pending') AS pending,
  (SELECT occurred_at FROM agent_activity WHERE agent_id=a.id AND actor='agent'
    ORDER BY occurred_at DESC,id DESC LIMIT 1) AS last_active`;

export async function lockAgent(db: Database, by: "id" | "key_digest", value: string, snapshot = false) {
  // Take one database snapshot before reading any page. Never wait behind
  // another request with a stale snapshot of its permissions or rate counter.
  if (snapshot) await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
  const {
    rows: [agent],
  } = await db.query<Agent>(
    `SELECT ${agentColumns} FROM workspace_agents a WHERE a.retired_at IS NULL AND environment=$1 AND a.${by}=$2
     FOR UPDATE OF a${snapshot ? " NOWAIT" : ""}`,
    [environment(), value],
  );
  check(agent, by === "id" ? 404 : 401, by === "id" ? "not_found" : "unauthorized");
  agent.policy = validatePolicy(agent.policy);
  agent.module_access = moduleAccess(agent.module_access);
  return agent;
}

export async function logActivity(db: Database, id: string, event: Activity, http?: ActivityHttp) {
  await db.query(
    `INSERT INTO agent_activity(agent_id,actor,action,result,request_id,item_count,fields,read_refs,
      http_method,http_status,request_url,url_redacted)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      id,
      event.actor,
      event.action,
      event.result,
      event.request_id ?? null,
      event.item_count ?? null,
      event.fields ?? [],
      event.read_refs ?? [],
      http?.method ?? null,
      http?.status ?? null,
      http?.url ?? null,
      http?.redacted ?? null,
    ],
  );
}
