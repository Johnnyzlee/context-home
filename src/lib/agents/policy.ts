import { scheduleDraft, ScheduleError } from "@/lib/schedule-format";

export const windows = [1, 7, 14, 30, 90] as const;
export const optionalFields = ["time", "location", "tags", "notes", "links"] as const;
export const modes = ["deny", "review", "allow"] as const;
export type Field = (typeof optionalFields)[number];
export type Mode = (typeof modes)[number];
export type Policy = {
  read: "none" | "own" | "window" | "all";
  days: number;
  fields: Field[];
  create: Mode;
  update: Mode;
  ownOnly: boolean;
};

export const closedPolicy: Policy = {
  read: "none",
  days: 7,
  fields: [],
  create: "deny",
  update: "deny",
  ownOnly: true,
};

export class AccessError extends Error {
  constructor(
    public status: number,
    code: string,
  ) {
    super(code);
  }
}

export function check(condition: unknown, status = 400, code = "invalid_request"): asserts condition {
  if (!condition) throw new AccessError(status, code);
}

export function positiveParam(value: string) {
  return /^[1-9]\d{0,5}$/.test(value);
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function validId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
  );
}

export function validatePolicy(value: unknown): Policy {
  check(object(value));
  const { read, days, fields, create, update, ownOnly } = value;
  check(read === "none" || read === "own" || read === "window" || read === "all");
  check(typeof days === "number" && windows.some((n) => n === days));
  check(
    Array.isArray(fields) &&
      fields.every((f) => optionalFields.includes(f)) &&
      fields.length === new Set(fields).size,
  );
  check(modes.some((v) => v === create) && modes.some((v) => v === update) && typeof ownOnly === "boolean");
  check(read !== "none" || update === "deny", 400, "read_required");
  return { read, days, fields, create: create as Mode, update: update as Mode, ownOnly };
}

export type Change = { title?: string; date?: string; time?: string; location?: string; revision?: number };
export type Operation = "create" | "update";

// Only these four fields are writable. Partial updates leave all other stored
// fields, links, tags and completion untouched.
export function parseChange(body: unknown, operation: Operation, policy: Policy): Change {
  check(object(body));
  const keys = Object.keys(body);
  check(keys.every((k) => ["title", "date", "time", "location", "revision"].includes(k)));
  for (const k of ["time", "location"] as const)
    check(!(k in body) || policy.fields.includes(k), 403, "forbidden");
  check(keys.some((k) => k !== "revision"));
  for (const k of keys) {
    if (k === "revision") continue;
    const v = body[k];
    check(typeof v === "string" && !/\p{Cc}/u.test(v) && v.length <= 500);
    if (k === "title" || k === "date") check(v.trim());
  }
  if (operation === "create") check(body.title && body.date && !("revision" in body));
  else
    check(
      Number.isSafeInteger(body.revision) && Number(body.revision) > 0 && Number(body.revision) < 2147483647,
    );
  return body as Change;
}

export type BasicEntry = { title: string; date: string; time: string | null; location: string | null };

export function validateEntry(
  change: Change,
  current: BasicEntry | null,
  start: string,
  end: string,
): BasicEntry {
  const data = new FormData();
  const values = {
    operation: "create",
    kind: "one-off",
    id: "event-draft",
    noteFormat: "markdown",
    note: "",
    estimate: "",
    title: change.title?.trim() ?? current?.title ?? "",
    date: change.date ?? current?.date ?? "",
    time: change.time?.trim() ?? current?.time ?? "",
    location: change.location?.trim() ?? current?.location ?? "",
  };
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  try {
    scheduleDraft(data);
  } catch (error) {
    if (error instanceof ScheduleError) throw new AccessError(400, "invalid_schedule");
    throw error;
  }
  check(values.date >= start && values.date <= end, 403, "outside_window");
  return {
    title: values.title,
    date: values.date,
    time: values.time || null,
    location: values.location || null,
  };
}

export function lastDay(start: string, days: number) {
  const date = new Date(start + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days - 1);
  return date.toISOString().slice(0, 10);
}
