import "server-only";
import { sqlClient as neon } from "@/lib/sql-client";
import { isDeepStrictEqual } from "node:util";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import {
  ScheduleError,
  entryKey,
  estimateMonth,
  oneOffDates,
  revision,
  scheduleDraft,
  validScheduleUrl,
  type ScheduleItem,
  type ScheduleKind,
  type ScheduleLink,
  type ScheduleWeekday,
  type ScheduleTag,
} from "@/lib/schedule-format";

type Row = {
  id: string;
  kind: ScheduleKind;
  title: string;
  date: string | null;
  startsOn: string | null;
  endsOn: string | null;
  estimate: string;
  revision: number;
  location: string | null;
  note: string | null;
  noteFormat: "plain" | "markdown";
  instructor: string | null;
  section: string | null;
  language: "zh-CN" | null;
  tags: ScheduleTag[];
  customTags: string[];
  time: string | null;
  status: "confirmed" | "trial" | null;
  weekdays: ScheduleWeekday[] | null;
  links: ScheduleLink[];
};

function toItem(row: Row): ScheduleItem {
  if (row.links.some((link) => !validScheduleUrl(link.href))) throw new ScheduleError("unavailable");
  const common = {
    id: row.id,
    title: row.title,
    location: row.location ?? undefined,
    note: row.note ?? undefined,
    language: row.language ?? undefined,
    links: row.links,
    tags: row.tags,
    customTags: row.customTags,
    estimate: row.estimate,
    noteFormat: row.noteFormat,
    revision: row.revision,
  };
  if (row.kind === "recurring")
    return {
      ...common,
      kind: "recurring",
      weekdays: row.weekdays!,
      time: row.time!,
      status: row.status!,
      startsOn: row.startsOn ?? undefined,
      endsOn: row.endsOn ?? undefined,
      instructor: row.instructor ?? undefined,
      section: row.section ?? undefined,
    };
  const item = { ...common, kind: "one-off", time: row.time ?? undefined } as const;
  return row.date
    ? { ...item, date: row.date, endsOn: row.endsOn ?? undefined }
    : { ...item, month: estimateMonth(row.estimate) };
}

async function query<T>(text: string, values: unknown[] = []): Promise<T[]> {
  const url = databaseConnection();
  if (!url) throw new ScheduleError("unavailable");
  try {
    return (await neon(url).query(text, values)) as T[];
  } catch {
    throw new ScheduleError("unavailable");
  }
}

// Only a verified import can serve an empty list. Retrieve ordered links in the
// same snapshot as the parent, including the first-link shortcut for Overview.
export async function scheduleItems(id?: string) {
  await requireSession("owner");
  if (id !== undefined) entryKey("one-off", id);
  const rows = await query<Row>(
    `SELECT e.id,e.kind,e.title,e.event_date::text AS date,e.starts_on::text AS "startsOn",
    e.ends_on::text AS "endsOn",e.time_text AS time,e.location,e.note,e.note_format AS "noteFormat",
    e.tags,e.custom_tags AS "customTags",e.language,e.weekdays,e.status,e.instructor,e.section,e.estimate,e.revision,
    coalesce((SELECT jsonb_agg(jsonb_build_object('href',href,'label',label) ORDER BY position)
      FROM schedule_links WHERE entry_id=e.id),'[]') AS links
    FROM schedule_import i LEFT JOIN schedule_entries e ON ($1::text IS NULL OR e.id=$1)
    WHERE i.singleton ORDER BY e.position`,
    [id ?? null],
  );
  if (!rows.length) throw new ScheduleError("unavailable");
  return rows.filter((row) => row.id).map(toItem);
}

function columns(item: ScheduleItem) {
  const weekly = item.kind === "recurring" ? item : null;
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    event_date: "date" in item ? item.date : null,
    estimate: item.estimate,
    starts_on: weekly?.startsOn,
    ends_on: item.endsOn,
    time_text: item.time,
    location: item.location,
    note: item.note,
    note_format: item.noteFormat,
    tags: item.tags,
    custom_tags: item.customTags,
    weekdays: weekly?.weekdays,
    status: weekly?.status,
    instructor: weekly?.instructor,
    section: weekly?.section,
    links: item.links,
  };
}

const fields =
  "title,event_date,estimate,starts_on,ends_on,time_text,location,note,note_format,tags,custom_tags,weekdays,status,instructor,section";
const values = fields
  .split(",")
  .map((column) => "d." + column)
  .join(",");

// Disjoint upsert and trim ranges replace links without a delete/insert race.
// All mutations depend on the successful guarded parent write, in one SQL statement.
const linkChanges = `
  , next_links AS (
    SELECT id, ord, link->>'href' href, link->>'label' label FROM saved
    CROSS JOIN LATERAL jsonb_array_elements($1::jsonb->'links') WITH ORDINALITY t(link,ord)
  ), put AS (
    INSERT INTO schedule_links(entry_id,position,href,label) SELECT id,ord,href,label FROM next_links
    ON CONFLICT(entry_id,position) DO UPDATE SET href=excluded.href,label=excluded.label
  ), trim AS (
    DELETE FROM schedule_links l USING saved WHERE l.entry_id=saved.id
    AND l.position > jsonb_array_length($1::jsonb->'links')
  ) SELECT id FROM saved`;

export async function saveSchedule(data: FormData) {
  await requireSession("owner");
  const operation = data.get("operation");
  if (operation !== "create" && operation !== "edit") throw new ScheduleError("invalid");
  const item = scheduleDraft(data);
  const create = operation === "create";
  if (create && !/^event-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(item.id))
    throw new ScheduleError("invalid");
  const payload = columns(item);
  const input = `WITH draft AS (SELECT d.* FROM jsonb_populate_record(NULL::schedule_entries,$1::jsonb) d
    WHERE EXISTS(SELECT 1 FROM schedule_import))`;
  const write = create
    ? `
    , claim AS (
      INSERT INTO schedule_creation_keys(request_id) SELECT substr(id,7)::uuid FROM draft
      ON CONFLICT DO NOTHING RETURNING request_id
    ), saved AS (
      INSERT INTO schedule_entries(id,kind,${fields}) SELECT d.id,d.kind,${values} FROM draft d CROSS JOIN claim RETURNING id
    )`
    : `
    , saved AS (
      UPDATE schedule_entries e SET (${fields})=(${values}),revision=e.revision+1,updated_at=now()
      FROM draft d WHERE e.id=d.id AND e.kind=d.kind AND e.revision=$2 RETURNING e.id
    )`;
  if (create && data.get("allowDuplicate") !== "yes") {
    const matches = await query<{ id: string }>(
      `SELECT id FROM schedule_entries WHERE kind=$1 AND lower(title)=lower($2)
      AND event_date IS NOT DISTINCT FROM $3::date AND id<>$4 LIMIT 1`,
      [item.kind, item.title, payload.event_date, item.id],
    );
    if (matches.length) throw new ScheduleError("duplicate");
  }
  const args: unknown[] = [JSON.stringify(payload)];
  if (!create) args.push(item.revision);
  const saved = await query(input + write + linkChanges, args);
  if (!saved.length) {
    // A retry can acknowledge an identical just-saved document, never reapply it.
    const [current] = await scheduleItems(item.id);
    if (
      !current ||
      current.revision !== (create ? 1 : item.revision + 1) ||
      !isDeepStrictEqual(columns(current), payload)
    )
      throw new ScheduleError("conflict");
  }
  return { kind: item.kind, id: item.id };
}

export async function changeScheduleDate(data: FormData) {
  await requireSession("owner");
  const key = entryKey(data.get("kind"), data.get("id"));
  if (key.kind !== "one-off") throw new ScheduleError("invalid");
  const { date, endsOn, estimate } = oneOffDates(data);
  const saved = await query(
    `UPDATE schedule_entries SET event_date=$1,ends_on=$2,estimate=$3,revision=revision+1,updated_at=now()
    WHERE id=$4 AND kind='one-off' AND revision=$5 AND EXISTS(SELECT 1 FROM schedule_import) RETURNING id`,
    [date ?? null, endsOn ?? null, estimate, key.id, revision(data)],
  );
  if (!saved.length) throw new ScheduleError("conflict");
  return key;
}

export async function deleteSchedule(data: FormData) {
  await requireSession("owner");
  const { kind, id } = entryKey(data.get("kind"), data.get("id"));
  if (data.get("confirm_delete") !== "yes") throw new ScheduleError("invalid");
  const deleted = await query(
    `DELETE FROM schedule_entries WHERE id=$1 AND kind=$2 AND revision=$3
    AND EXISTS(SELECT 1 FROM schedule_import) RETURNING id`,
    [id, kind, revision(data)],
  );
  if (!deleted.length) throw new ScheduleError("conflict");
}

export async function completionKeys() {
  await requireSession("owner");
  const rows = await query<{ key: string }>(
    "SELECT entry_kind || ':' || entry_id AS key FROM schedule_manual_completions",
  );
  return new Set(rows.map((row) => row.key));
}
export async function setCompletion(data: FormData, completed: boolean) {
  await requireSession("owner");
  const { kind, id } = entryKey(data.get("kind"), data.get("id"));
  const result = await query(
    `WITH parent AS (
    SELECT id,kind FROM schedule_entries WHERE id=$1 AND kind=$2 AND revision=$3
      AND EXISTS(SELECT 1 FROM schedule_import) FOR UPDATE
  ) ` +
      (completed
        ? `INSERT INTO schedule_manual_completions(entry_id,entry_kind)
      SELECT id,kind FROM parent ON CONFLICT DO NOTHING RETURNING entry_id`
        : `DELETE FROM schedule_manual_completions c USING parent WHERE c.entry_id=parent.id AND c.entry_kind=parent.kind RETURNING entry_id`),
    [id, kind, revision(data)],
  );
  if (!result.length) throw new ScheduleError("conflict");
}
