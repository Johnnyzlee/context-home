import "server-only";
import { randomUUID } from "node:crypto";
import { sqlClient as neon } from "@/lib/sql-client";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import {
  positionTracks,
  positionStatuses,
  quantFields,
  quantId,
  quantKinds,
  quantTopics,
  quantUrl,
} from "@/lib/quant-format";
import { threadDate } from "@/lib/thread-format";

export type ResearchCompany = {
  id: string;
  name: string;
  description: string;
  locations: string[];
  roles: string[];
  website: string;
  careers_url: string;
  summary: string;
  full_time: string;
  internship: string;
  notes: string;
  record: string;
  revision: number;
  created_at: string;
  updated_at: string;
};
export type ResearchPosition = {
  id: string;
  company_id: string;
  title: string;
  locations: string[];
  track: keyof typeof positionTracks;
  start_year: number | null;
  status: keyof typeof positionStatuses;
  eligibility: string;
  apply_url: string;
  apply_method: string;
  notes: string;
  about: string;
  source_url: string;
  checked_on: string | null;
  revision: number;
};
export type ResearchMaterial = {
  id: string;
  company_id: string;
  title: string;
  body: string;
  kind: keyof typeof quantKinds;
  topic: keyof typeof quantTopics;
  source_url: string;
  source_context: string;
  source_date: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
};
export class ResearchError extends Error {
  constructor(
    public readonly code:
      | "invalid-input"
      | "conflict"
      | "not-found"
      | "duplicate"
      | "storage-unavailable",
  ) {
    super(code);
  }
}
type Input = Record<string, string>;
// Tables are selected exclusively from this server-side allowlist. No form value
// or route parameter can become a SQL identifier.
const industries = ["quant", "crypto", "ai", "others"] as const;
export function createResearchStore(industry: (typeof industries)[number]) {
  if (!industries.includes(industry)) throw new ResearchError("invalid-input");
  const companyTable = industry + "_companies";
  const materialTable = industry + "_materials";
  let client: ReturnType<typeof neon> | undefined;
  async function query<T>(
    source: string,
    parameters: unknown[] = [],
  ): Promise<T[]> {
    const connection = databaseConnection();
    if (!connection) throw new ResearchError("storage-unavailable");
    try {
      return (await (client ??= neon(connection)).query(
        source,
        parameters,
      )) as T[];
    } catch (error) {
      throw new ResearchError(
        (error as { code?: string }).code === "23505"
          ? "duplicate"
          : "storage-unavailable",
      );
    }
  }
  function text(value: string | undefined, limit: number, required = false) {
    const result = (value ?? "").replace(/\r\n?/g, "\n").trim();
    if ((required && !result) || result.length > limit || result.includes("\0"))
      throw new ResearchError("invalid-input");
    return result;
  }
  function id(value: string) {
    if (!quantId(value)) throw new ResearchError("invalid-input");
    return value;
  }
  function revision(value: string) {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 1)
      throw new ResearchError("invalid-input");
    return n;
  }
  function url(value: string | undefined) {
    const s = text(value, 2000);
    if (s && !quantUrl(s)) throw new ResearchError("invalid-input");
    return s;
  }
  function choices(value: string | undefined) {
    const items = [
      ...new Set(
        text(value, 2020)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    if (items.length > 20 || items.some((s) => s.length > 100))
      throw new ResearchError("invalid-input");
    return items;
  }
  function changed(rows: { id: string }[]) {
    if (!rows.length) throw new ResearchError("conflict");
    return rows[0].id;
  }
  const positions = industry + "_positions";
  const positionOrder = "p.start_year NULLS LAST, lower(p.title), p.id";

  async function getPositions(
    input: {
      q?: string;
      locations?: string[];
      tracks?: string[];
      page?: number;
    } = {},
  ) {
    await requireSession("owner");
    const selectedLocations = (input.locations ?? []).map(location => text(location, 100, true));
    const selectedTracks = input.tracks ?? [];
    if (selectedTracks.some(track => !Object.hasOwn(positionTracks, track)))
      throw new ResearchError("invalid-input");
    // Every predicate must match the same job, even for multi-office employers.
    const where = `($1='' OR strpos(lower(concat_ws(' ',c.name,p.title,p.eligibility,p.notes,p.about,p.apply_method,
      p.apply_url,array_to_string(p.locations,' '),p.start_year::text)),lower($1))>0)
      AND (cardinality($2::text[])=0 OR p.locations && $2::text[])
      AND (cardinality($3::text[])=0 OR p.track=ANY($3::text[]))`;
    const values = [
      text(input.q, 200),
      selectedLocations,
      selectedTracks,
    ];
    const from = `FROM ${positions} p JOIN ${companyTable} c ON c.id=p.company_id WHERE ${where}`;
    const [[count], locations] = await Promise.all([
      query<{ total: number; groups: number }>(
        `SELECT count(*)::int AS total,count(DISTINCT c.id)::int AS groups ${from}`,
        values,
      ),
      query<{ location: string }>(
        `SELECT DISTINCT unnest(locations) AS location FROM ${positions} ORDER BY location`,
      ),
    ]);
    const pages = Math.max(1, Math.ceil(count.groups / 25));
    const page = Math.min(
      pages,
      Math.max(1, Number.isSafeInteger(input.page) ? input.page! : 1),
    );
    const companies = await query<{
      id: string;
      name: string;
      positions: ResearchPosition[];
    }>(
      `SELECT c.id,c.name,json_agg(p ORDER BY ${positionOrder}) AS positions ${from}
        GROUP BY c.id,c.name ORDER BY lower(c.name),c.id LIMIT 25 OFFSET $4`,
      [...values, (page - 1) * 25],
    );
    return {
      companies,
      locations: locations.map((r) => r.location),
      ...count,
      page,
      pages,
    };
  }

  async function savePosition(input: Input) {
    await requireSession("owner");
    if (
      !Object.hasOwn(positionTracks, input.track) ||
      !Object.hasOwn(positionStatuses, input.status) ||
      (input.checked_on && !threadDate(input.checked_on)) ||
      (input.start_year && !/^(19\d{2}|20\d{2}|2100)$/.test(input.start_year))
    ) {
      throw new ResearchError("invalid-input");
    }
    const values = [
      id(input.company_id),
      text(input.title, 180, true),
      choices(input.locations),
      input.track,
      input.start_year || null,
      input.status,
      text(input.eligibility, 500),
      url(input.apply_url),
      text(input.apply_method, 500),
      text(input.notes, 10000),
      input.about === undefined ? null : text(input.about, 10000),
      url(input.source_url),
      input.checked_on || null,
      input.id ? id(input.id) : randomUUID(),
      ...(input.id ? [revision(input.revision)] : []),
    ];
    const write = input.id
      ? `UPDATE ${positions} SET title=$2,locations=$3::text[],track=$4,start_year=$5::int,status=$6,
          eligibility=$7,apply_url=$8,apply_method=$9,notes=$10,
          about=coalesce($11,about),source_url=$12,checked_on=$13::date,
          revision=revision+1,updated_at=now()
          WHERE company_id=$1::uuid AND id=$14::uuid AND revision=$15 RETURNING id,company_id`
      : `INSERT INTO ${positions} (company_id,title,locations,track,start_year,status,eligibility,
          apply_url,apply_method,notes,about,source_url,checked_on,id)
          SELECT $1::uuid,$2,$3::text[],$4,$5::int,$6,$7,$8,$9,$10,coalesce($11,''),$12,$13::date,$14::uuid
          WHERE EXISTS (SELECT 1 FROM ${companyTable} WHERE id=$1::uuid) RETURNING id,company_id`;
    return changed(
      await query<{ id: string }>(
        `WITH written AS (${write}),
      touched AS (UPDATE ${companyTable} SET updated_at=now(),revision=revision+1
        WHERE id IN (SELECT company_id FROM written)) SELECT id FROM written`,
        values,
      ),
    );
  }

  async function deletePosition(input: Input) {
    await requireSession("owner");
    return changed(
      await query<{ id: string }>(
        `WITH removed AS (
      DELETE FROM ${positions} WHERE company_id=$1::uuid AND id=$2::uuid AND revision=$3 RETURNING id,company_id
      ), touched AS (UPDATE ${companyTable} SET updated_at=now(),revision=revision+1
        WHERE id IN (SELECT company_id FROM removed)) SELECT id FROM removed`,
        [id(input.company_id), id(input.id), revision(input.revision)],
      ),
    );
  }

  const companyColumns = "c.*, c.created_at::text, c.updated_at::text";
  const materialColumns =
    "m.*, m.source_date::text, m.created_at::text, m.updated_at::text";
  const where = `($1 = '' OR strpos(lower(concat_ws(' ',c.name,c.summary,c.website,c.careers_url,
      array_to_string(c.locations,' '),array_to_string(c.roles,' '))),lower($1))>0)
    AND ($2='' OR $2=ANY(c.locations)) AND ($3='' OR $3=ANY(c.roles))`;

  async function getIndex(
    input: { q?: string; location?: string; role?: string; page?: number } = {},
  ) {
    await requireSession("owner");
    const values = [
      text(input.q, 200),
      text(input.location, 100),
      text(input.role, 100),
    ];
    const [count] = await query<{ count: number }>(
      `SELECT count(*)::integer AS count FROM ${companyTable} c WHERE ${where}`,
      values,
    );
    const pages = Math.max(1, Math.ceil(count.count / 25));
    const page = Math.min(
      pages,
      Math.max(1, Number.isSafeInteger(input.page) ? input.page! : 1),
    );
    const [companies, locations, roles] = await Promise.all([
      query<ResearchCompany>(
        `SELECT ${companyColumns} FROM ${companyTable} c WHERE ${where} ORDER BY c.updated_at DESC,c.id DESC LIMIT 25 OFFSET $4`,
        [...values, (page - 1) * 25],
      ),
      query<{ value: string }>(
        `SELECT DISTINCT unnest(locations) AS value FROM ${companyTable} ORDER BY value`,
      ),
      query<{ value: string }>(
        `SELECT DISTINCT unnest(roles) AS value FROM ${companyTable} ORDER BY value`,
      ),
    ]);
    return {
      companies,
      locations: locations.map((x) => x.value),
      roles: roles.map((x) => x.value),
      total: count.count,
      page,
      pages,
    };
  }
  async function getCompany(companyId: string, kind = "", requestedPage = 1) {
    await requireSession("owner");
    id(companyId);
    if (kind && !Object.hasOwn(quantKinds, kind))
      throw new ResearchError("invalid-input");
    const [company] = await query<ResearchCompany>(
      `SELECT ${companyColumns} FROM ${companyTable} c WHERE c.id=$1::uuid`,
      [companyId],
    );
    if (!company) throw new ResearchError("not-found");
    const [count] = await query<{ count: number }>(
      `SELECT count(*)::integer AS count FROM ${materialTable} WHERE company_id=$1::uuid AND ($2='' OR kind=$2)`,
      [companyId, kind],
    );
    const pages = Math.max(1, Math.ceil(count.count / 20));
    const page = Math.min(
      pages,
      Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1),
    );
    const materials = await query<ResearchMaterial>(
      `SELECT ${materialColumns} FROM ${materialTable} m WHERE company_id=$1::uuid AND ($2='' OR kind=$2)
      ORDER BY COALESCE(m.source_date,(m.created_at AT TIME ZONE 'Asia/Hong_Kong')::date) DESC,m.created_at DESC,m.id DESC LIMIT 20 OFFSET $3`,
      [companyId, kind, (page - 1) * 20],
    );
    const jobs = await query<ResearchPosition>(
      `SELECT p.*,p.checked_on::text FROM ${positions} p WHERE p.company_id=$1::uuid ORDER BY ${positionOrder}`,
      [companyId],
    );
    return {
      company,
      positions: jobs,
      materials,
      total: count.count,
      page,
      pages,
    };
  }
  async function saveCompany(input: Input) {
    await requireSession("owner");
    const values = [
      text(input.name, 160, true),
      input.id && !Object.hasOwn(input, "description") ? null : text(input.description, 300),
      choices(input.locations),
      choices(input.roles),
      url(input.website),
      url(input.careers_url),
      text(input.summary, 10000),
      ...Object.keys(quantFields).map((key) =>
        input.id && !Object.hasOwn(input, key) ? null : text(input[key], 4000),
      ),
    ];
    if (!input.id)
      return changed(
        await query<{ id: string }>(
          `INSERT INTO ${companyTable} (name,description,locations,roles,website,careers_url,summary,full_time,internship,notes,record,id)
      VALUES ($1,$2,$3::text[],$4::text[],$5,$6,$7,$8,$9,$10,$11,$12::uuid) RETURNING id`,
          [...values, randomUUID()],
        ),
      );
    return changed(
      await query<{ id: string }>(
        `UPDATE ${companyTable} SET name=$1,description=coalesce($2,description),locations=$3::text[],roles=$4::text[],website=$5,careers_url=$6,summary=$7,
      full_time=coalesce($8,full_time),internship=coalesce($9,internship),notes=coalesce($10,notes),record=coalesce($11,record),
      revision=revision+1,updated_at=now() WHERE id=$12::uuid AND revision=$13 RETURNING id`,
        [...values, id(input.id), revision(input.revision)],
      ),
    );
  }
  async function updateField(input: Input) {
    await requireSession("owner");
    if (!Object.hasOwn(quantFields, input.field))
      throw new ResearchError("invalid-input");
    // Only the fixed column allowlist may enter the SQL identifier position.
    return changed(
      await query<{ id: string }>(
        `UPDATE ${companyTable} SET ${input.field}=$1,revision=revision+1,updated_at=now() WHERE id=$2::uuid AND revision=$3 RETURNING id`,
        [text(input.value, 4000), id(input.id), revision(input.revision)],
      ),
    );
  }
  async function deleteCompany(input: Input) {
    await requireSession("owner");
    return changed(
      await query<{ id: string }>(
        `DELETE FROM ${companyTable} WHERE id=$1::uuid AND revision=$2 RETURNING id`,
        [id(input.id), revision(input.revision)],
      ),
    );
  }
  async function saveMaterial(input: Input) {
    await requireSession("owner");
    if (
      !Object.hasOwn(quantKinds, input.kind) ||
      !Object.hasOwn(quantTopics, input.topic) ||
      (input.source_date && !threadDate(input.source_date))
    )
      throw new ResearchError("invalid-input");
    const values = [
      id(input.company_id),
      text(input.title, 160, true),
      text(input.body, 20000, true),
      input.kind,
      input.topic,
      url(input.source_url),
      text(input.source_context, 300),
      input.source_date || null,
    ];
    const write = input.id
      ? `UPDATE ${materialTable} SET title=$2,body=$3,kind=$4,topic=$5,source_url=$6,source_context=$7,source_date=$8::date,revision=revision+1,updated_at=now() WHERE company_id=$1::uuid AND id=$9::uuid AND revision=$10 RETURNING id,company_id`
      : `INSERT INTO ${materialTable}(company_id,title,body,kind,topic,source_url,source_context,source_date,id) SELECT $1::uuid,$2,$3,$4,$5,$6,$7,$8::date,$9::uuid WHERE EXISTS (SELECT 1 FROM ${companyTable} WHERE id=$1::uuid) RETURNING id,company_id`;
    return changed(
      await query<{ id: string }>(
        `WITH written AS (${write}), touched AS (UPDATE ${companyTable} SET updated_at=now(),revision=revision+1 WHERE id IN (SELECT company_id FROM written)) SELECT id FROM written`,
        [
          ...values,
          input.id ? id(input.id) : randomUUID(),
          ...(input.id ? [revision(input.revision)] : []),
        ],
      ),
    );
  }
  async function deleteMaterial(input: Input) {
    await requireSession("owner");
    return changed(
      await query<{ id: string }>(
        `WITH removed AS (DELETE FROM ${materialTable} WHERE id=$1::uuid AND company_id=$2::uuid AND revision=$3 RETURNING id,company_id),
      touched AS (UPDATE ${companyTable} SET updated_at=now(),revision=revision+1 WHERE id IN (SELECT company_id FROM removed)) SELECT id FROM removed`,
        [id(input.id), id(input.company_id), revision(input.revision)],
      ),
    );
  }
  return {
    getPositions,
    savePosition,
    deletePosition,
    getIndex,
    getCompany,
    saveCompany,
    updateField,
    deleteCompany,
    saveMaterial,
    deleteMaterial,
  };
}
