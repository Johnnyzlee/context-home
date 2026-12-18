import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

function requireMatch(ok) {
  if (!ok) throw Error("schedule-import-mismatch");
}

function importRows({ dated, recurring }, timings) {
  const pending = new Map(timings.map((t) => [t.entry_id, t]));
  const entries = [];
  function add(item, kind, timing) {
    const month = item.datePrecision === "month";
    requireMatch(!item.href && !item.hrefLabel && !item.referenceHref && !item.referenceLabel);
    requireMatch(!month || (item.date.endsWith("-01") && !item.endsOn));
    requireMatch(!timing || month || timing.title != null);
    const estimate = month
      ? new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
          new Date(item.date),
        )
      : "";
    entries.push({
      id: item.id,
      kind,
      title: item.title,
      event_date: timing?.confirmed_on ?? (month ? null : (item.date ?? null)),
      original_month: month ? item.date : null,
      estimate: timing?.estimate ?? estimate,
      starts_on: item.startsOn ?? null,
      ends_on: item.endsOn ?? null,
      time_text: item.time ?? null,
      location: item.location ?? null,
      note: item.note ?? null,
      note_format: "plain",
      tags: item.tags,
      language: item.language ?? null,
      weekdays: item.weekdays ?? null,
      status: item.status ?? null,
      instructor: item.instructor ?? null,
      section: item.section ?? null,
      revision: timing?.revision ?? 1,
      links: item.links ?? [],
      created_at: timing?.created_at ?? null,
    });
  }
  for (const item of dated) {
    const timing = pending.get(item.id);
    requireMatch(!timing || timing.title === null);
    add(item, "one-off", timing);
    pending.delete(item.id);
  }
  for (const timing of pending.values()) {
    requireMatch(timing.title && timing.entry_id.startsWith("pending-web-"));
    add({ id: timing.entry_id, title: timing.title, tags: [] }, "one-off", timing);
  }
  for (const item of recurring) add(item, "recurring");
  return entries;
}

// The caller owns the transaction. Lock out old writers until verification and the
// cutover marker commit together. Never replay an import over acceptance edits.
export async function importSchedule(client, registry = { dated: [], recurring: [] }) {
  const digest = createHash("sha256").update(JSON.stringify(registry)).digest("hex");
  await client.query("LOCK TABLE schedule_import IN SHARE ROW EXCLUSIVE MODE");
  const done = (await client.query("SELECT source_digest FROM schedule_import")).rows[0];
  if (done) {
    requireMatch(done.source_digest === digest);
    return { alreadyImported: true };
  }
  await client.query(
    "LOCK TABLE schedule_pending_dates, schedule_entries, schedule_links, schedule_manual_completions IN SHARE ROW EXCLUSIVE MODE",
  );
  requireMatch(!(await client.query("SELECT 1 FROM schedule_entries LIMIT 1")).rows.length);
  const oldDates =
    "SELECT entry_id, title, estimate, confirmed_on::text, revision, created_at::text FROM schedule_pending_dates ORDER BY created_at, entry_id";
  const oldCompletions =
    "SELECT entry_kind, entry_id, completed_at::text FROM schedule_manual_completions ORDER BY entry_kind,entry_id";
  const timing = (await client.query(oldDates)).rows;
  const completions = (await client.query(oldCompletions)).rows;
  const expected = importRows(registry, timing);
  requireMatch(
    completions.every((c) => expected.some((e) => e.id === c.entry_id && e.kind === c.entry_kind)),
  );
  await client.query(
    `INSERT INTO schedule_entries(id,kind,title,event_date,original_month,estimate,starts_on,ends_on,
      time_text,location,note,note_format,tags,language,weekdays,status,instructor,section,revision,created_at)
    SELECT r.id,r.kind,r.title,r.event_date,r.original_month,r.estimate,r.starts_on,r.ends_on,
      r.time_text,r.location,r.note,r.note_format,r.tags,r.language,r.weekdays,r.status,r.instructor,r.section,
      r.revision,coalesce(r.created_at,now())
    FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY t(body,ord)
    CROSS JOIN LATERAL jsonb_populate_record(NULL::schedule_entries,body) r ORDER BY ord`,
    [JSON.stringify(expected)],
  );
  await client.query(
    `INSERT INTO schedule_links(entry_id, position, label, href)
    SELECT body->>'id',ord,link->>'label',link->>'href' FROM jsonb_array_elements($1::jsonb) t(body)
    CROSS JOIN LATERAL jsonb_array_elements(body->'links') WITH ORDINALITY l(link,ord)`,
    [JSON.stringify(expected)],
  );

  const actual = (
    await client.query(`SELECT e.id,e.kind,e.title,e.event_date::text,e.original_month::text,e.estimate,
    e.starts_on::text,e.ends_on::text,e.time_text,e.location,e.note,e.note_format,e.tags,e.language,e.weekdays,
    e.status,e.instructor,e.section,e.revision,CASE WHEN p.entry_id IS NOT NULL THEN e.created_at::text END AS created_at,
    coalesce((SELECT jsonb_agg(jsonb_build_object('label',l.label,'href',l.href) ORDER BY position)
      FROM schedule_links l WHERE l.entry_id=e.id),'[]') AS links
    FROM schedule_entries e LEFT JOIN schedule_pending_dates p ON p.entry_id=e.id ORDER BY position`)
  ).rows;
  // Normalize parser-created null prototypes only. Never trim text, change order or log a row.
  requireMatch(isDeepStrictEqual(JSON.parse(JSON.stringify(expected)), actual));
  requireMatch(isDeepStrictEqual(timing, (await client.query(oldDates)).rows));
  requireMatch(isDeepStrictEqual(completions, (await client.query(oldCompletions)).rows));
  await client.query("INSERT INTO schedule_import(source_digest) VALUES($1)", [digest]);
  return {
    entries: actual.length,
    links: actual.flatMap((e) => e.links).length,
    notes: actual.filter((e) => e.note !== null).length,
    timing: timing.length,
    completions: completions.length,
  };
}
