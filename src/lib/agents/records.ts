import "server-only";
import { randomUUID } from "node:crypto";
import { prepareApplication, readCareer } from "@/lib/agents/career";
import { collection, fieldName, reference, type Collection, type Field } from "@/lib/agents/collections";
import { canWrite } from "@/lib/agents/modules";
import { readRadar } from "@/lib/agents/radar";
import { AccessError, check, type Operation } from "@/lib/agents/policy";
import { pageSize } from "@/lib/agents/schedules";
import type { Agent, Database } from "@/lib/agents/storage";
import { itemFields, InventoryError } from "@/lib/inventory-format";
import { threadDate } from "@/lib/thread-format";
import { accountValues } from "@/lib/wallet-account-format";
import { walletBenefitValues } from "@/lib/wallet-benefit-format";
import { walletAmount, WalletError } from "@/lib/wallet-format";
import { membershipValues } from "@/lib/wallet-membership-format";

type Values = Record<string, unknown>;
type RecordRow = Values & { id: string; revision?: number };
const opaqueId = /^[0-9a-f]{64}$/;

// Columns, aliases and clauses come exclusively from the collection registry.
// Keep numerics exact and parent references opaque, even in Owner preview.
function columns(spec: Collection) {
  return Object.entries(spec.fields ?? {}).map(([column, field]) => {
    const value =
      field.kind === "parent"
        ? reference(column)
        : `r.${column}${["flag", "interval"].includes(field.kind) ? "" : "::text"}`;
    return `${value} AS "${fieldName(column)}"`;
  });
}

export async function readRecords(db: Database, agent: Agent, path: string, page: number, at = new Date()) {
  const spec = collection(path);
  const level = agent.module_access[spec.module];
  check(level !== "off", 404, "not_found");
  const editable = canWrite(level) && !!spec.fields;
  const limit = pageSize + 1,
    offset = (page - 1) * pageSize;
  let rows: RecordRow[];
  if (spec.module === "radar") rows = await readRadar(db, agent, limit, offset, at);
  else if (spec.module === "career") rows = await readCareer(db, path, editable, limit, offset);
  else {
    const fields = [`${reference()} AS id`, ...columns(spec)];
    if (spec.extra) fields.push(spec.extra);
    if (editable) fields.push("r.revision");
    rows = (
      await db.query<RecordRow>(
        `SELECT ${fields.join(",")} FROM ${spec.table} r ORDER BY ${spec.order},r.id LIMIT $1 OFFSET $2`,
        [limit, offset],
      )
    ).rows;
    if (path === "threads/events") for (const row of rows) if (row.kind === "status") delete row.revision;
  }
  return { page, nextPage: rows.length > pageSize ? page + 1 : null, items: rows.slice(0, pageSize) };
}

function parseValue(field: Field, raw: unknown) {
  if (field.nullable && raw === null) return null;
  if (field.kind === "flag") {
    check(typeof raw === "boolean");
    return raw;
  }
  if (field.kind === "interval") {
    check(typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= 999);
    return raw;
  }
  check(typeof raw === "string" && !raw.includes("\0") && raw.isWellFormed());
  const value = raw.replace(/\r\n?/g, "\n").trim();
  if (field.required || field.nullable) check(value.length);
  if (field.kind === "choice") check(field.values?.includes(value));
  if (field.kind === "date") check(threadDate(value));
  if (field.kind === "parent") check(opaqueId.test(value));
  if (field.max) check(value.length <= field.max);
  return value;
}

function parseFields(fields: Record<string, Field>, operation: Operation, body: unknown, career: boolean) {
  check(body && typeof body === "object" && !Array.isArray(body));
  const input = body as Values;
  const change: Values = {};
  if (operation === "update") {
    const rev = input.revision;
    check(
      career
        ? typeof rev === "string" && opaqueId.test(rev)
        : typeof rev === "number" && Number.isSafeInteger(rev) && rev > 0,
    );
    change.revision = rev;
  }
  const patch: Values = {};
  for (const [column, field] of Object.entries(fields)) {
    const key = fieldName(column);
    if (!Object.hasOwn(input, key)) {
      check(operation === "update" || !field.required);
      continue;
    }
    check(operation === "create" || field.kind !== "parent");
    let value = parseValue(field, input[key]);
    if (column === "currency" && typeof value === "string") value = value.toUpperCase();
    change[key] = value;
    patch[column] = value;
  }
  check(Object.keys(patch).length && Object.keys(change).length === Object.keys(input).length);
  return { change, patch };
}

// Re-run the web form's cross-field rules on the merged state. Only submitted
// columns will be written. Unexposed columns never enter a proposal.
function validateFields(path: string, fields: Record<string, Field>, patch: Values, current?: RecordRow) {
  const input: Record<string, string> = {};
  for (const column of Object.keys(fields)) {
    const value = Object.hasOwn(patch, column) ? patch[column] : current?.[fieldName(column)];
    input[column] = String(value ?? "");
  }
  try {
    switch (path) {
      case "inventory": {
        const data = new FormData();
        for (const [k, v] of Object.entries(input)) data.set(k, v);
        itemFields(data);
        break;
      }
      case "wallet":
        walletAmount(input);
        check(Boolean(input.billing_interval) === Boolean(input.billing_unit));
        if (current?.date && "auto_renew" in patch && patch.auto_renew !== current.autoRenew)
          check("date" in patch);
        break;
      case "wallet/balances":
        accountValues(input);
        break;
      case "wallet/memberships":
        membershipValues(input);
        break;
      case "wallet/benefits":
        walletBenefitValues(input);
        break;
    }
  } catch (error) {
    if (error instanceof InventoryError || error instanceof WalletError)
      throw new AccessError(400, "invalid_request");
    throw error;
  }
}

export async function prepareRecord(
  db: Database,
  agent: Agent,
  path: string,
  operation: Operation,
  body: unknown,
  ref?: string,
) {
  const spec = collection(path);
  check(canWrite(agent.module_access[spec.module]) && spec.fields, 403, "forbidden");
  const { change, patch } = parseFields(spec.fields, operation, body, path === "career");
  check(operation === "create" ? !ref : ref && opaqueId.test(ref));
  if (path === "career") return { change, ...(await prepareApplication(db, change, ref)) };

  let current: RecordRow | undefined;
  if (ref) {
    current = (
      await db.query<RecordRow>(
        `SELECT r.id,r.revision,${columns(spec).join(",")}
      FROM ${spec.table} r WHERE ${reference()}=$1 FOR UPDATE`,
        [ref],
      )
    ).rows[0];
    check(current && current.kind !== "status", 404, "not_found");
    check(current.revision === change.revision, 409, "conflict");
  }
  validateFields(path, spec.fields, patch, current);
  let target = current
    ? String(current.name || current.service || current.title || current.diaryDate || ref)
    : undefined;
  for (const [column, field] of Object.entries(spec.fields)) {
    if (!field.parent || current) continue;
    const parent = collection(field.parent);
    check(parent.module === spec.module && parent.table, 403, "forbidden");
    const title = field.parent === "diary" ? "diary_date::text" : "title";
    const guard = field.parent === "threads/events" ? "AND kind<>'status'" : "";
    const row = (
      await db.query<{ id: string; label: string }>(
        `SELECT r.id,${title} AS label FROM ${parent.table} r WHERE ${reference()}=$1 ${guard} FOR UPDATE`,
        [patch[column]],
      )
    ).rows[0];
    check(row, 404, "not_found");
    target = row.label || String(patch[column]);
    patch[column] = row.id;
  }
  if (!current && spec.module === "threads") patch.content_format = "markdown";
  return {
    entryId: current?.id ?? randomUUID(),
    target,
    change,
    async apply(id: string) {
      const keys = Object.keys(patch);
      const args = [id, ...Object.values(patch)];
      const slots = keys.map((_, i) => "$" + (i + 2));
      if (current) {
        const assignments = keys.map((k, i) => k + "=" + slots[i]);
        const saved = await db.query(
          `UPDATE ${spec.table} SET ${assignments.join(",")},revision=revision+1,updated_at=now()
          WHERE id=$1 AND revision=$${args.length + 1} RETURNING id`,
          [...args, current.revision],
        );
        check(saved.rows.length, 409, "conflict");
      } else {
        const saved = await db.query(
          `INSERT INTO ${spec.table}(id,${keys.join(",")}) VALUES($1,${slots.join(",")})
            ON CONFLICT DO NOTHING RETURNING id`,
          args,
        );
        check(saved.rows.length, 409, "conflict");
      }
      if (path === "threads/events" || path === "threads/comments") {
        const from =
          path === "threads/events"
            ? "thread_events e WHERE e.id=$1"
            : "thread_events e JOIN thread_comments c ON e.id=c.event_id WHERE c.id=$1";
        await db.query(
          `UPDATE workspace_threads SET updated_at=now(),revision=revision+1
          WHERE id=(SELECT e.thread_id FROM ${from})`,
          [id],
        );
      }
    },
  };
}
