import "server-only";
import { createHash } from "node:crypto";
import { sqlClient as neon } from "@/lib/sql-client";
import { careerOpportunities, careerTrackLabels, type CareerOpportunity } from "@/content/career";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import { isIsoCalendarDate } from "@/lib/diary-format";

type Event = { date: string; description: string };
type Progress = { currentStatus: string; nextStep: string; notes?: string; history: readonly Event[] };
type Row = Progress & { id: string; revision: number; deleted: boolean; passed: boolean };
export class ProgressError extends Error {
  constructor(public code: "invalid-input" | "not-found" | "unavailable" | "conflict") {
    super(code);
  }
}
const webIdPattern = /^web-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type CardDetails = Pick<
  CareerOpportunity,
  "id" | "organization" | "role" | "tags" | "language" | "location"
> & { track: string };
export type CardRow = Row & {
  organization: string | null;
  role: string;
  track: string;
  location: string | null;
};

function identify(value: unknown) {
  if (typeof value !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) || value.length > 200)
    throw new ProgressError("invalid-input");
  const registered = careerOpportunities.find((item) => item.id === value);
  if (!registered && !webIdPattern.test(value)) throw new ProgressError("not-found");
  return { id: value, registered };
}
function details(registered?: CareerOpportunity, row?: CardRow): CardDetails {
  if (row?.organization) {
    // Split only an exact copy of this registry entry's former display text.
    // A location explicitly cleared in the new form stays empty.
    const legacyTrack =
      row.location === null &&
      registered?.trackDetail &&
      registered.location &&
      row.track === `${registered.trackDetail} · ${registered.location}`;
    return {
      id: row.id,
      organization: row.organization,
      role: row.role,
      track: legacyTrack ? registered.trackDetail! : row.track,
      location: legacyTrack ? registered.location : row.location || undefined,
      language: registered?.language,
      tags: registered?.tags ?? [],
    };
  }
  if (!registered) throw new ProgressError("not-found");
  return { ...registered, track: registered.trackDetail || careerTrackLabels[registered.track] };
}
function initial(item: CareerOpportunity): Progress {
  return {
    currentStatus: item.nextAction ?? "",
    nextStep: "",
    ...(item.notes ? { notes: item.notes } : {}),
    history: item.history ?? [],
  };
}
function baseline(item: CareerOpportunity) {
  return createHash("sha256")
    .update(JSON.stringify([details(item), initial(item)]))
    .digest("hex");
}
function text(value: unknown, required = false, limit = 20000): string {
  if (
    typeof value !== "string" ||
    value.length > limit ||
    value.includes("\0") ||
    (required && !value.trim())
  )
    throw new ProgressError("invalid-input");
  return value;
}
function event(date: unknown, description: unknown): Event {
  if (typeof date !== "string" || !isIsoCalendarDate(date)) throw new ProgressError("invalid-input");
  return { date, description: text(description, true, 40002) };
}
const columns =
  'application_id AS id, current_status AS "currentStatus", next_step AS "nextStep", application_notes AS notes, history, revision, deleted, passed';
const cardQuery = `SELECT ${columns}, w.organization, w.role_title AS role, w.track,
  w.location FROM career_application_progress p
  LEFT JOIN career_web_applications w USING (application_id)`;

async function query<T>(sql: string, args: unknown[]) {
  const db = databaseConnection();
  if (!db) throw new ProgressError("unavailable");
  try {
    return (await neon(db).query(sql, args)) as T[];
  } catch {
    throw new ProgressError("unavailable");
  }
}
function decode(r: Row): Progress {
  if (
    typeof r.currentStatus !== "string" ||
    typeof r.nextStep !== "string" ||
    !Array.isArray(r.history) ||
    !Number.isSafeInteger(r.revision) ||
    r.revision < 1
  )
    throw new ProgressError("unavailable");
  return {
    currentStatus: r.currentStatus,
    nextStep: r.nextStep,
    ...(r.notes ? { notes: text(r.notes, false, 23000) } : {}),
    history: r.history.map((e) => event(e.date, e.description)),
  };
}
export const activeCardsQuery = `${cardQuery} WHERE w.creation_hash IS NOT NULL OR application_id=ANY($1::text[])
       ORDER BY w.created_at DESC NULLS LAST, application_id`;

// Shared projection merges saved overrides with the registry and respects deletion markers.
export function applicationCardsFromRows(rows: CardRow[]) {
  const hidden = new Set(rows.filter((r) => r.deleted).map((r) => r.id));
  const active = rows.filter((r) => !r.deleted);
  const saved = new Map(active.map((r) => [r.id, decode(r)]));
  const persisted = new Map(active.map((r) => [r.id, r]));
  const web = active.filter((r) => webIdPattern.test(r.id));
  return {
    available: true,
    cards: [
      ...web.map((r) => ({
        opportunity: details(undefined, r),
        progress: saved.get(r.id),
        passed: r.passed,
      })),
      ...careerOpportunities
        .filter((item) => !hidden.has(item.id))
        .map((opportunity) => ({
          opportunity: details(opportunity, persisted.get(opportunity.id)),
          progress: saved.get(opportunity.id) ?? initial(opportunity),
          passed: persisted.get(opportunity.id)?.passed ?? false,
        })),
    ],
  };
}
export async function getApplicationCards() {
  await requireSession("owner");
  try {
    const rows = await query<CardRow>(activeCardsQuery, [careerOpportunities.map((x) => x.id)]);
    return applicationCardsFromRows(rows);
  } catch {
    return {
      available: false,
      cards: [],
    };
  }
}
export async function getApplicationEditor(id: string) {
  await requireSession("owner");
  const { registered } = identify(id);
  const [r] = await query<CardRow>(`${cardQuery} WHERE application_id=$1`, [id]);
  if (r?.deleted || (!registered && !r?.organization)) throw new ProgressError("not-found");
  return {
    opportunity: details(registered, r),
    progress: r ? decode(r) : initial(registered!),
    passed: r?.passed ?? false,
    revision: r?.revision ?? 0,
    deleteProof: deletionProof(id, registered),
    baseline: registered ? baseline(registered) : "",
  };
}

function checkFields(data: FormData, names: string[]) {
  const allowed = new Set([...names, "date", "description", "applicationNotes", "passed"]);
  if (data.getAll("applicationNotes").length > 1) throw new ProgressError("invalid-input");
  for (const key of data.keys()) if (!allowed.has(key)) throw new ProgressError("invalid-input");
  for (const key of names) if (data.getAll(key).length !== 1) throw new ProgressError("invalid-input");
}
// A form opened before Pipeline groups were added must retain the stored choice.
function passedValue(data: FormData) {
  const values = data.getAll("passed");
  if (!values.length) return null;
  if (values.length !== 1 || (values[0] !== "true" && values[0] !== "false"))
    throw new ProgressError("invalid-input");
  return values[0] === "true";
}
function progressValues(data: FormData) {
  const dates = data.getAll("date"),
    descriptions = data.getAll("description");
  if (dates.length !== descriptions.length || dates.length > 1000) throw new ProgressError("invalid-input");
  const history = dates.flatMap((d, i) =>
    d === "" && descriptions[i] === "" ? [] : [event(d, descriptions[i])],
  );
  return [text(data.get("currentStatus")), text(data.get("nextStep")), JSON.stringify(history)];
}

const detailFields = ["organization", "role", "track", "location"];
function detailValues(data: FormData) {
  const organization = text(data.get("organization"), true, 300).trim();
  const role = text(data.get("role"), true, 300).trim();
  const track = text(data.get("track"), true, 300);
  const location = text(data.get("location"), false, 300);
  return [organization, role, track, location.trim() ? location : ""];
}

export async function createApplication(data: FormData) {
  await requireSession("owner");
  checkFields(data, ["id", ...detailFields, "currentStatus", "nextStep"]);
  const id = text(data.get("id"));
  if (!webIdPattern.test(id) || careerOpportunities.some((item) => item.id === id))
    throw new ProgressError("invalid-input");
  const values = [id, ...progressValues(data), ...detailValues(data)];
  const notes = text(data.get("applicationNotes") ?? "", false, 23000);
  const passed = passedValue(data) ?? false;
  // Active creates keep the original receipt format for pre-group retries.
  const receipt = notes ? [...values, notes] : values;
  const hash = createHash("sha256")
    .update(JSON.stringify(passed ? [...receipt, true] : receipt))
    .digest("hex");
  const inserted = await query(
    `WITH added AS (
      INSERT INTO career_application_progress(application_id,current_status,next_step,history,application_notes,passed)
      VALUES ($1,$2,$3,$4::jsonb,$10,$11) ON CONFLICT DO NOTHING RETURNING application_id
    ) INSERT INTO career_web_applications(application_id,organization,role_title,track,location,creation_hash)
      SELECT application_id,$5,$6,$7,$8,$9 FROM added RETURNING application_id`,
    [...values, hash, notes || null, passed],
  );
  if (!inserted.length) {
    const replay = await query(
      "SELECT 1 FROM career_web_applications WHERE application_id=$1 AND creation_hash=$2",
      [id, hash],
    );
    if (!replay.length) throw new ProgressError("conflict");
  }
  return id;
}
function deletionProof(id: string, registered?: CareerOpportunity) {
  return createHash("sha256")
    .update(JSON.stringify(registered ?? id))
    .digest("hex");
}
function readRevision(data: FormData) {
  const rev = data.get("revision");
  if (typeof rev !== "string" || !/^(0|[1-9]\d{0,9})$/.test(rev) || Number(rev) >= 2147483647)
    throw new ProgressError("invalid-input");
  return rev;
}

export async function saveApplicationProgress(data: FormData) {
  await requireSession("owner");
  const { id, registered } = identify(data.get("id"));
  const rev = readRevision(data);
  checkFields(data, [
    "id",
    "revision",
    "baseline",
    ...detailFields,
    "currentStatus",
    "nextStep",
    "applicationNotes",
  ]);
  if ((!registered && rev === "0") || (registered && data.get("baseline") !== baseline(registered)))
    throw new ProgressError("conflict");
  const notes = text(data.get("applicationNotes"), false, 23000);
  const values = [id, ...progressValues(data), notes || null, rev, ...detailValues(data), passedValue(data)];
  // A single progress revision controls the complete form and gates the details write.
  const result = await query(
    `WITH saved AS (
       INSERT INTO career_application_progress(application_id,current_status,next_step,history,application_notes,passed)
       SELECT $1,$2,$3,$4::jsonb,$5,COALESCE($11::boolean,false) WHERE $6::int=0
       ON CONFLICT DO NOTHING RETURNING application_id
     ), edited AS (
       UPDATE career_application_progress SET current_status=$2,next_step=$3,history=$4::jsonb,
         application_notes=$5,passed=COALESCE($11::boolean,passed),revision=revision+1
       WHERE application_id=$1 AND revision=$6::int AND NOT deleted RETURNING application_id
     ), touched AS (SELECT * FROM saved UNION ALL SELECT * FROM edited)
     INSERT INTO career_web_applications(application_id,organization,role_title,track,location,creation_hash)
       SELECT t.application_id,$7,$8,$9,$10,w.creation_hash
       FROM touched t LEFT JOIN career_web_applications w USING(application_id)
       ON CONFLICT(application_id) DO UPDATE SET organization=excluded.organization,role_title=excluded.role_title,
         track=excluded.track,location=excluded.location
       RETURNING application_id`,
    values,
  );
  if (!result.length) {
    const same = await query(
      `SELECT 1 FROM career_application_progress JOIN career_web_applications USING(application_id)
       WHERE application_id=$1 AND current_status=$2 AND next_step=$3 AND history=$4::jsonb
         AND application_notes IS NOT DISTINCT FROM $5 AND revision=$6::int+1 AND NOT deleted
         AND organization=$7 AND role_title=$8 AND track=$9 AND location=$10
         AND ($11::boolean IS NULL OR passed=$11)`,
      values,
    );
    if (!same.length) throw new ProgressError("conflict");
  }
  return id;
}

export async function deleteApplication(data: FormData) {
  await requireSession("owner");
  const fields = ["id", "revision", "deleteProof"];
  if ([...data.keys()].length !== fields.length || fields.some((k) => data.getAll(k).length !== 1))
    throw new ProgressError("invalid-input");
  const { id, registered } = identify(data.get("id"));
  const rev = readRevision(data);
  if ((!registered && rev === "0") || data.get("deleteProof") !== deletionProof(id, registered))
    throw new ProgressError("conflict");
  // The primary key serializes first edit vs first deletion, even for registry-only cards.
  const removed =
    rev === "0"
      ? await query(
          `INSERT INTO career_application_progress(application_id,current_status,next_step,history,deleted)
     VALUES ($1,'','','[]',true) ON CONFLICT DO NOTHING RETURNING application_id`,
          [id],
        )
      : await query(
          `WITH removed AS (
       UPDATE career_application_progress SET deleted=true,passed=false,current_status='',next_step='',history='[]',application_notes=NULL,revision=revision+1
       WHERE application_id=$1 AND revision=$2 AND NOT deleted RETURNING application_id
     ), details AS (
       DELETE FROM career_web_applications USING removed WHERE career_web_applications.application_id=removed.application_id
     ) SELECT application_id FROM removed`,
          [id, rev],
        );
  if (!removed.length) {
    const replay = await query(
      "SELECT 1 FROM career_application_progress WHERE application_id=$1 AND deleted AND revision=$2",
      [id, Number(rev) + 1],
    );
    if (!replay.length) throw new ProgressError("conflict");
  }
}
