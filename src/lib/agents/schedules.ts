import "server-only";

import { dateKeyInHongKong } from "@/lib/calendar";
import { scheduleTagLabels, type ScheduleTag } from "@/lib/schedule-format";
import {
  check,
  lastDay,
  parseChange,
  validateEntry,
  type BasicEntry,
  type Operation,
} from "@/lib/agents/policy";
import { type Agent, type Database } from "@/lib/agents/storage";

export const pageSize = 25;
type Row = BasicEntry & {
  id: string;
  kind: "one-off" | "recurring";
  ends_on: string | null;
  revision: number;
  own: boolean;
  tags: ScheduleTag[];
  custom_tags: string[];
  note: string | null;
  links: { label: string; href: string }[];
};
type SavedRow = Omit<Row, "date" | "own" | "revision"> & {
  date: string | null;
  estimate: string;
  starts_on: string | null;
  weekdays: string[] | null;
  status: "trial" | "confirmed" | null;
};

// Some legacy IDs include descriptive slugs. Only opaque references leave the site.
const reference = "encode(sha256(convert_to(e.id,'UTF8')),'hex')";
const ownership = `EXISTS(SELECT 1 FROM agent_requests r WHERE r.agent_id=$1
  AND r.resource='schedules' AND r.operation='create' AND r.state='applied' AND r.entry_id=e.id)`;
const visible = `NOT EXISTS (SELECT 1 FROM schedule_manual_completions c
  WHERE c.entry_kind=e.kind AND c.entry_id=e.id)`;
const basic = "e.title,e.event_date::text AS date,e.time_text AS time,e.location";
const optional = `e.time_text AS time,e.location,e.tags,e.custom_tags,e.note,
  coalesce((SELECT jsonb_agg(jsonb_build_object('label',label,'href',href) ORDER BY position)
    FROM schedule_links WHERE entry_id=e.id),'[]') AS links`;

export function windowFor(agent: Agent, days = agent.policy.days, at = new Date()) {
  const start = dateKeyInHongKong(at);
  check(Number.isInteger(days) && days >= 1 && days <= agent.policy.days, 403, "outside_window");
  return { start, end: lastDay(start, days) };
}

function project(row: Row | SavedRow, agent: Agent) {
  const { fields } = agent.policy;
  return {
    id: row.id,
    kind: row.kind,
    date: row.date,
    title: row.title,
    ...(row.ends_on && { endsOn: row.ends_on }),
    ...(fields.includes("time") && { time: row.time }),
    ...(fields.includes("location") && { location: row.location }),
    ...(fields.includes("notes") && { notes: row.note }),
    ...(fields.includes("links") && { links: row.links }),
    ...(fields.includes("tags") && {
      tags: [...row.tags.map((k) => scheduleTagLabels[k]), ...row.custom_tags],
    }),
  };
}

async function requireImport(db: Database) {
  check((await db.query("SELECT 1 FROM schedule_import WHERE singleton")).rows.length, 503, "unavailable");
}

// The full collection contains saved records, including undated ones. It never
// consults completion overrides or advertises editability. Weekly patterns
// appear once, even without a start or end. Use the agenda for revisions.
async function allSchedules(db: Database, agent: Agent, page: number) {
  const { rows } = await db.query<SavedRow>(
    `SELECT ${reference} AS id,e.kind,e.title,e.event_date::text AS date,e.estimate,
       e.starts_on::text AS starts_on,e.ends_on::text AS ends_on,e.weekdays,e.status,${optional}
     FROM schedule_entries e
     ORDER BY e.event_date DESC NULLS LAST,e.kind,e.starts_on DESC NULLS LAST,e.id
     LIMIT $1 OFFSET $2`,
    [pageSize + 1, (page - 1) * pageSize],
  );
  return {
    start: null,
    end: null,
    page,
    nextPage: rows.length > pageSize ? page + 1 : null,
    items: rows.slice(0, pageSize).map((row) => ({
      ...project(row, agent),
      ...(row.kind === "recurring"
        ? { startsOn: row.starts_on, weekdays: row.weekdays, status: row.status }
        : !row.date && { estimate: row.estimate }),
    })),
  };
}

// Both Owner preview and Agent GET call this projection.
export async function readSchedules(
  db: Database,
  agent: Agent,
  page: number,
  days?: number,
  at = new Date(),
) {
  check(agent.policy.read !== "none", 403, "forbidden");
  await requireImport(db);
  if (agent.policy.read === "all" && days === undefined) return allSchedules(db, agent, page);
  const { start, end } = windowFor(agent, days, at);
  const { read, update, ownOnly } = agent.policy;
  const { rows } = await db.query<Row>(
    `WITH upcoming AS (
      SELECT e.*, ${ownership} AS own FROM schedule_entries e
      WHERE ${visible} AND (
        (e.kind='one-off' AND e.event_date >= $2::date AND coalesce(e.ends_on,e.event_date) <= $3::date)
        OR (e.kind='recurring' AND e.status='confirmed')
      )
    ), occurrences AS (
      SELECT id,event_date AS day FROM upcoming WHERE kind='one-off'
      UNION ALL
      SELECT id, $2::date + n FROM upcoming
      CROSS JOIN generate_series(0, $3::date - $2::date) n
      WHERE kind='recurring' AND (starts_on IS NULL OR starts_on<=$2::date+n)
        AND (ends_on IS NULL OR ends_on>=$2::date+n)
        AND lower(to_char($2::date+n,'FMDay'))=ANY(weekdays)
    )
    SELECT ${reference} AS id,e.kind,e.own,e.title,o.day::text AS date,${optional},
      CASE WHEN e.kind='one-off' THEN e.ends_on::text END AS ends_on,
      e.revision
    FROM upcoming e JOIN occurrences o ON e.id=o.id WHERE ($4::boolean OR e.own)
    ORDER BY o.day,CASE WHEN $7::boolean THEN e.time_text END,e.id LIMIT $5 OFFSET $6`,
    [
      agent.id,
      start,
      end,
      read !== "own",
      pageSize + 1,
      (page - 1) * pageSize,
      agent.policy.fields.includes("time"),
    ],
  );
  return {
    start,
    end,
    page,
    nextPage: rows.length > pageSize ? page + 1 : null,
    items: rows.slice(0, pageSize).map((row) => ({
      ...project(row, agent),
      ...(row.kind === "one-off" &&
        !row.ends_on &&
        update !== "deny" &&
        (!ownOnly || row.own) && { revision: row.revision }),
    })),
  };
}

export async function prepareSchedule(
  db: Database,
  agent: Agent,
  operation: Operation,
  body: unknown,
  ref?: string,
) {
  const { policy } = agent;
  check(policy[operation] !== "deny", 403, "forbidden");
  const change = parseChange(body, operation, policy);
  await requireImport(db);
  const { start, end } = windowFor(agent);
  let current: (BasicEntry & { id: string; revision: number }) | null = null;
  if (operation === "update") {
    check(policy.read !== "none" && ref, 403, "forbidden");
    const {
      rows: [target],
    } = await db.query<BasicEntry & { id: string; revision: number }>(
      `SELECT e.id,e.revision,${basic} FROM schedule_entries e
        WHERE e.kind='one-off' AND e.event_date BETWEEN $2::date AND $3::date
        AND e.ends_on IS NULL AND ${visible} AND ${reference}=$4
        AND (${ownership} OR $5::boolean) FOR UPDATE OF e`,
      [agent.id, start, end, ref, policy.read !== "own" && !policy.ownOnly],
    );
    check(target, 404, "not_found");
    check(target.revision === change.revision, 409, "conflict");
    current = target;
  }
  const entry = validateEntry(change, current, start, end);
  return { operation, change, current, entry };
}

export type Prepared = Awaited<ReturnType<typeof prepareSchedule>>;

export async function applySchedule(db: Database, id: string, write: Prepared) {
  const { entry, current } = write;
  const values = [id, entry.title, entry.date, entry.time, entry.location];
  if (!current) {
    await db.query(
      `INSERT INTO schedule_entries(id,kind,title,event_date,time_text,location,note_format,tags)
      VALUES($1,'one-off',$2,$3,$4,$5,'markdown','{}')`,
      values,
    );
  } else {
    const saved = await db.query(
      `UPDATE schedule_entries SET title=$2,event_date=$3,
      time_text=$4,location=$5,updated_at=now(),revision=revision+1
      WHERE id=$1 AND revision=$6 RETURNING id`,
      [...values, current.revision],
    );
    check(saved.rows.length, 409, "conflict");
  }
}
