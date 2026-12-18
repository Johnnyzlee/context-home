import "server-only";
import { check, AccessError, positiveParam, validId } from "@/lib/agents/policy";
import {
  digest,
  transaction,
  lockAgent,
  logActivity,
  type Agent,
  type Database,
  type Activity,
} from "@/lib/agents/storage";
import { sharedFiles, sharedAttachment, attachmentResponse } from "@/lib/private-files";
import { collectionTitle } from "@/lib/agents/collections";
import { readAllRadar, readAllSchedules, readSnapshot } from "@/lib/agents/full-reads";
import { readRecords } from "@/lib/agents/records";
import { findReceipt, receipt, submitWrite, writeMode } from "@/lib/agents/requests";
import { readSchedules, windowFor } from "@/lib/agents/schedules";
import { scopedOpenApi } from "@/lib/agents/openapi";
import { schemaHashHeader } from "@/lib/agents/openapi/common";
import { activityHttp } from "@/lib/agents/activity-http";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      ...privateHeaders,
      ...(status === 401 && { "WWW-Authenticate": "Bearer" }),
    },
  });
}
function failure(error: unknown) {
  return error instanceof AccessError
    ? json({ error: error.message }, error.status)
    : json({ error: "unavailable" }, 503);
}

async function readBody(request: Request, limit: number) {
  check(
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json",
    415,
    "json_required",
  );
  const reader = request.body?.getReader();
  check(reader);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new AccessError(413, "too_large");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))) as unknown;
  } catch {
    throw new AccessError(400, "invalid_json");
  }
}

function positive(text: string | null) {
  if (text === null) return;
  check(positiveParam(text));
  return Number(text);
}

function fullRead(request: Request, path: string[]) {
  if (path.length !== 1 || !["GET", "HEAD"].includes(request.method)) return false;
  return (
    path[0] === "snapshot" ||
    (["schedules", "radar"].includes(path[0]) && new URL(request.url).searchParams.has("all"))
  );
}

function allPages(query: URLSearchParams) {
  if (!query.has("all")) return false;
  check(query.size === 1 && query.get("all") === "true");
  return true;
}

async function dispatch(
  db: Database,
  agent: Agent,
  request: Request,
  path: string[],
  event: Activity,
  body: unknown,
) {
  const [route, id] = path;
  const query = new URL(request.url).searchParams;
  check(path.length <= 3 && path.every((segment) => segment && !segment.includes("/")), 404, "not_found");
  const read = request.method === "GET" || request.method === "HEAD";
  if (route === "files") {
    check(read, 405, "method_not_allowed");
    check(!query.size && path.length <= 2, 404, "not_found");
    event.action = id ? "Read file" : "Read shared files";
    if (!id) {
      const items = await sharedFiles(db, agent);
      event.item_count = items.length;
      event.read_refs = items.map((item) => item.id);
      return json({ items });
    }
    const file = await sharedAttachment(db, agent, id);
    event.item_count = 1;
    event.read_refs = [file.id];
    return attachmentResponse(file);
  }
  if (route === "snapshot") {
    check(!id, 404, "not_found");
    check(read, 405, "method_not_allowed");
    event.action = "Read snapshot";
    check(!query.size);
    const data = await readSnapshot(db, agent);
    const entries = Object.entries(data.collections);
    event.fields = entries.map(([path, { items }]) => path + " · " + items.length);
    if (data.collections.schedules) event.fields.push(...agent.policy.fields);
    event.read_refs = entries.flatMap(([path, { items }]) => items.map((item) => path + "/" + item.id));
    event.item_count = event.read_refs.length;
    const response = json(data);
    response.headers.set(schemaHashHeader, data.schemaHash);
    return response;
  }
  if (read && route === "schedules" && !id) {
    event.action = "Read schedules";
    const all = allPages(query);
    if (!all)
      check([...query.keys()].every((k) => (k === "days" || k === "page") && query.getAll(k).length === 1));
    const data = all
      ? await readAllSchedules(db, agent)
      : await readSchedules(db, agent, positive(query.get("page")) ?? 1, positive(query.get("days")));
    event.item_count = data.items.length;
    event.read_refs = data.items.map((item) => item.id);
    event.fields = [
      ...(data.start ? [data.start, data.end] : ["All schedules"]),
      all ? "All pages" : "Page " + data.page,
      ...agent.policy.fields,
    ];
    return json(data);
  }
  if (read && !["access", "requests", "openapi.json"].includes(route)) {
    const resource = path.join("/");
    event.action = "Read " + collectionTitle(resource);
    const all = resource === "radar" && allPages(query);
    if (!all) check([...query.keys()].every((k) => k === "page") && query.getAll("page").length <= 1);
    const data = all
      ? await readAllRadar(db, agent)
      : await readRecords(db, agent, resource, positive(query.get("page")) ?? 1);
    event.item_count = data.items.length;
    event.fields = [all ? "All pages" : "Page " + data.page];
    event.read_refs = data.items.map((item) => item.id);
    return json(data);
  }
  check(!query.size);
  if (read && route === "access" && !id) {
    event.action = "Check access";
    const agendaWindow = windowFor(agent);
    return json({
      schedule: agent.policy,
      sharedFiles: agent.shared_files,
      modules: agent.module_access,
      ...(agent.policy.read === "all" ? { start: null, end: null, agendaWindow } : agendaWindow),
      expiresAt: agent.expires_at,
    });
  }
  if (read && route === "openapi.json" && !id) {
    event.action = "Read API schema";
    const { body, schemaHash } = scopedOpenApi(agent.policy, agent.module_access, agent.shared_files);
    return new Response(body, {
      headers: { ...privateHeaders, "Content-Type": "application/json", [schemaHashHeader]: schemaHash },
    });
  }
  if (read && route === "requests" && path.length === 2 && validId(id)) {
    event.action = "Check receipt";
    const row = await findReceipt(db, agent, id);
    check(row, 404, "not_found");
    event.request_id = id;
    return json(receipt(row));
  }
  const operation = request.method === "POST" ? "create" : request.method === "PATCH" && id ? "update" : null;
  check(operation, 405, "method_not_allowed");
  const resource = operation === "update" ? path.slice(0, -1).join("/") : path.join("/");
  const ref = operation === "update" ? path.at(-1) : undefined;
  const title = resource === "schedules" ? "schedule" : collectionTitle(resource);
  event.action = (operation === "create" ? "Create " : "Update ") + title;
  writeMode(agent, resource, operation);
  if (ref) check(/^[0-9a-f]{64}$/.test(ref));
  const key = request.headers.get("idempotency-key");
  check(validId(key), 400, "invalid_idempotency_key");
  if (body instanceof AccessError) throw body;
  const { row, replayed } = await submitWrite(db, agent, resource, operation, key, body, ref);
  event.request_id = key;
  event.fields = Object.keys(body as object).filter((k) => k !== "revision");
  event.result = replayed ? "replayed" : row.state;
  return json(receipt(row), row.state === "pending" ? 202 : 200);
}

// No session or browser fallback. Reject malformed credentials before connecting.
// Decode bounded input before taking locks so a slow upload cannot block revocation.
export async function agentRequest(request: Request, path: string[]) {
  const match = /^Bearer (cha_[A-Za-z0-9_-]{43})$/i.exec(request.headers.get("authorization") ?? "");
  if (!match) return json({ error: "unauthorized" }, 401);
  try {
    const body =
      request.method === "POST" || request.method === "PATCH"
        ? await readBody(request, path[0] === "schedules" ? 8192 : 256 * 1024).catch((error) =>
            error instanceof AccessError ? error : new AccessError(400, "invalid_body"),
          )
        : undefined;
    return await transaction(async (db) => {
      const agent = await lockAgent(db, "key_digest", digest(match[1]), fullRead(request, path));
      // Denials at the gate have a separate audit budget. They cannot
      // prolong a lockout or fill the log without bound in a single minute.
      const {
        rows: [{ admitted, rejected }],
      } = await db.query<{ admitted: number; rejected: number }>(
        `SELECT count(*) FILTER (WHERE result NOT IN ('unauthorized','rate_limited'))::int AS admitted,
                count(*) FILTER (WHERE result IN ('unauthorized','rate_limited'))::int AS rejected
         FROM agent_activity
        WHERE agent_id=$1 AND actor='agent' AND occurred_at>clock_timestamp()-interval '1 minute'`,
        [agent.id],
      );
      let event: Activity = { actor: "agent", action: "API request", result: "allowed" };
      if (!agent.active || admitted >= 60) {
        const error = agent.active
          ? new AccessError(429, "rate_limited")
          : new AccessError(401, "unauthorized");
        const response = failure(error);
        if (rejected < 60) {
          event.result = error.message;
          await logActivity(db, agent.id, event, activityHttp(request, response));
        }
        return response;
      }
      let result: Response;
      await db.query("SAVEPOINT api_call");
      try {
        result = await dispatch(db, agent, request, path, event, body);
      } catch (error) {
        await db.query("ROLLBACK TO SAVEPOINT api_call");
        // No attempted write, record reference or database error text may
        // escape a rolled-back call. Log only the public failure code.
        event = {
          actor: "agent",
          action: event.action,
          result: error instanceof AccessError ? error.message : "unavailable",
        };
        result = failure(error);
        // A permitted snapshot can exceed the body budget. Keep the error
        // body unchanged and let paged fallback use the same discovery rule.
        if (path[0] === "snapshot" && event.result === "pagination_required") {
          result.headers.set(
            schemaHashHeader,
            scopedOpenApi(agent.policy, agent.module_access, agent.shared_files).schemaHash,
          );
        }
      }
      if (request.method === "HEAD") {
        event.fields = [];
        event.read_refs = [];
        event.item_count = 0;
      }
      await logActivity(db, agent.id, event, activityHttp(request, result));
      return result;
    });
  } catch (error) {
    return failure(error);
  }
}
