import "server-only";
import { randomUUID } from "node:crypto";
import { careerActivities, careerOpportunities } from "@/content/career";
import { activeCardsQuery, applicationCardsFromRows, type CardRow } from "@/lib/career-progress";
import { check } from "@/lib/agents/policy";
import { digest, type Database } from "@/lib/agents/storage";

async function applications(db: Database) {
  const { rows } = await db.query<CardRow>(activeCardsQuery, [careerOpportunities.map((c) => c.id)]);
  const versions = new Map(rows.map((r) => [r.id, r.revision]));
  return applicationCardsFromRows(rows).cards.map(({ opportunity: o, progress: p, passed }) => {
    const data = {
      organization: o.organization,
      role: o.role,
      track: o.track,
      location: o.location ?? "",
      currentStatus: p?.currentStatus ?? "",
      nextStep: p?.nextStep ?? "",
      notes: p?.notes ?? "",
      passed,
      history: p?.history ?? [],
    };
    const version = versions.get(o.id) ?? 0;
    // A registry edit can change the baseline without a Postgres write.
    return { key: o.id, version, data, revision: digest(JSON.stringify([o.id, version, data])) };
  });
}

const researchColumns: Record<string, string> = {
  "career/companies": `name,description,locations,roles,summary,full_time AS "fullTime",internship,notes,record`,
  "career/positions": `encode(sha256(convert_to(company_id::text,'UTF8')),'hex') AS "companyId",title,locations,track,
    start_year AS "startYear",status,eligibility,about,apply_method AS "applyMethod",notes,checked_on::text AS "checkedOn"`,
  "career/materials": `encode(sha256(convert_to(company_id::text,'UTF8')),'hex') AS "companyId",title,body,kind,topic,
    source_context AS "sourceContext",source_date::text AS "sourceDate"`,
};

export async function readCareer(
  db: Database,
  path: string,
  editable: boolean,
  limit: number,
  offset: number,
) {
  if (path === "career") {
    return (await applications(db)).slice(offset, offset + limit).map(({ key, revision, data }) => ({
      id: digest(key),
      ...data,
      ...(editable && { revision }),
    }));
  }
  if (path === "career/activities") {
    return [...careerActivities]
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
      .slice(offset, offset + limit)
      .map(({ id, title, date, endsOn, time, location, kind, status, note }) => ({
        id: digest(id),
        title,
        date,
        endsOn,
        time,
        location,
        kind,
        status,
        note,
      }));
  }
  check(Object.hasOwn(researchColumns, path), 404, "not_found");
  const table = path.split("/")[1];
  const union = ["quant", "crypto", "ai", "others"]
    .map(
      (area) =>
        `SELECT '${area}' AS area,encode(sha256(convert_to(id::text,'UTF8')),'hex') AS id,${researchColumns[path]}
       FROM ${area}_${table}`,
    )
    .join(" UNION ALL ");
  return (await db.query<{ id: string }>(`${union} ORDER BY area,id LIMIT $1 OFFSET $2`, [limit, offset]))
    .rows;
}

export async function prepareApplication(db: Database, change: Record<string, unknown>, ref?: string) {
  const current = ref ? (await applications(db)).find((row) => digest(row.key) === ref) : undefined;
  if (ref) {
    check(current, 404, "not_found");
    check(change.revision === current.revision, 409, "conflict");
  }
  const key = current?.key ?? "web-" + randomUUID();
  const data = {
    location: "",
    currentStatus: "",
    nextStep: "",
    notes: "",
    passed: false,
    history: [],
    ...current?.data,
    ...change,
  } as Record<string, unknown>;
  return {
    entryId: key,
    target: current ? current.data.organization + " · " + current.data.role : undefined,
    async apply(id: string) {
      // Preserve history and any existing web receipt. An untouched registry item
      // gets its first saved override only after the baseline revision matches.
      const values = [id, data.currentStatus, data.nextStep, data.notes || null, data.passed];
      const saved = current?.version
        ? await db.query(
            `UPDATE career_application_progress SET current_status=$2,next_step=$3,application_notes=$4,
              passed=$5,revision=revision+1 WHERE application_id=$1 AND revision=$6 AND NOT deleted RETURNING application_id`,
            [...values, current.version],
          )
        : await db.query(
            `INSERT INTO career_application_progress(application_id,current_status,next_step,application_notes,passed,history)
            VALUES($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT DO NOTHING RETURNING application_id`,
            [...values, JSON.stringify(data.history)],
          );
      check(saved.rows.length, 409, "conflict");
      await db.query(
        `INSERT INTO career_web_applications(application_id,organization,role_title,track,location,creation_hash)
          VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(application_id) DO UPDATE SET organization=excluded.organization,
          role_title=excluded.role_title,track=excluded.track,location=excluded.location`,
        [
          id,
          data.organization,
          data.role,
          data.track,
          data.location,
          id.startsWith("web-") ? digest(JSON.stringify([id, data])) : null,
        ],
      );
    },
  };
}
