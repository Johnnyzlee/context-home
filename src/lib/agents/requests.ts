import "server-only";
import { randomUUID } from "node:crypto";
import { collection, collectionTitle } from "@/lib/agents/collections";
import { canWrite } from "@/lib/agents/modules";
import { check, type Change, type Operation } from "@/lib/agents/policy";
import { prepareRecord } from "@/lib/agents/records";
import { applySchedule, prepareSchedule } from "@/lib/agents/schedules";
import { digest, type Agent, type Database } from "@/lib/agents/storage";

export type Receipt = {
  request_id: string;
  operation: Operation;
  state: "applied" | "pending" | "rejected" | "cancelled";
  entry_id: string;
  fingerprint: string;
  resource: string;
  proposal: Change | { values: Record<string, unknown>; target?: string } | null;
};

export async function findReceipt(db: Database, agent: Agent, id: string) {
  const {
    rows: [row],
  } = await db.query<Receipt>("SELECT * FROM agent_requests WHERE agent_id=$1 AND request_id=$2", [
    agent.id,
    id,
  ]);
  return row;
}

export function receipt(row: Receipt) {
  return {
    requestId: row.request_id,
    operation: row.operation,
    ...(row.resource !== "schedules" && { resource: row.resource }),
    state: row.state,
    ...(row.state === "applied" && { id: digest(row.entry_id) }),
  };
}

export function writeMode(agent: Agent, resource: string, operation: Operation) {
  if (resource === "schedules") {
    const mode = agent.policy[operation];
    check(mode !== "deny", 403, "forbidden");
    return mode;
  }
  const spec = collection(resource);
  const level = agent.module_access[spec.module];
  check(level !== "off", 404, "not_found");
  check(spec.fields && canWrite(level), 403, "forbidden");
  return level;
}

async function prepare(
  db: Database,
  agent: Agent,
  resource: string,
  operation: Operation,
  body: unknown,
  ref?: string,
) {
  if (resource === "schedules") {
    const write = await prepareSchedule(db, agent, operation, body, ref);
    return {
      entryId: write.current?.id ?? "event-" + randomUUID(),
      proposal: write.change,
      apply: (id: string) => applySchedule(db, id, write),
    };
  }
  const { entryId, change, target, apply } = await prepareRecord(db, agent, resource, operation, body, ref);
  return { entryId, proposal: { values: change, target }, apply };
}

export async function submitWrite(
  db: Database,
  agent: Agent,
  resource: string,
  operation: Operation,
  id: string,
  body: unknown,
  ref?: string,
) {
  const mode = writeMode(agent, resource, operation);
  // Preserve legacy Schedule fingerprints for outstanding retries.
  const fingerprint = digest(
    JSON.stringify(resource === "schedules" ? [operation, ref, body] : [resource, operation, ref, body]),
  );
  const existing = await findReceipt(db, agent, id);
  if (existing) {
    check(
      existing.resource === resource && existing.fingerprint === fingerprint,
      409,
      "idempotency_conflict",
    );
    return { row: existing, replayed: true };
  }
  const write = await prepare(db, agent, resource, operation, body, ref);
  const pending = mode === "review";
  check(!pending || agent.pending < 50, 429, "review_queue_full");
  if (!pending) await write.apply(write.entryId);
  const {
    rows: [row],
  } = await db.query<Receipt>(
    `INSERT INTO agent_requests(agent_id,request_id,fingerprint,operation,entry_id,state,proposal,resource)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [
      agent.id,
      id,
      fingerprint,
      operation,
      write.entryId,
      pending ? "pending" : "applied",
      pending ? write.proposal : null,
      resource,
    ],
  );
  return { row, replayed: false };
}

export async function decide(db: Database, agent: Agent, id: string, approve: boolean) {
  const request = await findReceipt(db, agent, id);
  check(request?.state === "pending" && request.proposal, 409, "conflict");
  const { operation, resource, proposal, entry_id: entryId } = request;
  if (approve) {
    check(agent.active && writeMode(agent, resource, operation) === "review", 409, "conflict");
    const data = "values" in proposal ? proposal.values : proposal;
    const ref = operation === "update" ? digest(entryId) : undefined;
    const write = await prepare(db, agent, resource, operation, data, ref);
    check(!ref || write.entryId === entryId, 409, "conflict");
    await write.apply(entryId);
  }
  await db.query("UPDATE agent_requests SET state=$3,proposal=NULL WHERE agent_id=$1 AND request_id=$2", [
    agent.id,
    id,
    approve ? "applied" : "rejected",
  ]);
  return operation + (resource === "schedules" ? "" : " · " + collectionTitle(resource));
}
