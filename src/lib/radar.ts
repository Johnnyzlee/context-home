import "server-only";
import { sqlClient as neon } from "@/lib/sql-client";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import { radarGroups, radarPhase, radarWindow, type RadarTiming } from "@/lib/radar-dates";
import { radarFields, radarRevision } from "@/lib/radar-fields";
import { RadarError, radarId, type RadarView } from "@/lib/radar-format";

type Summary = RadarTiming & { id: string; revision: number; title: string };
type Details = Pick<ReturnType<typeof radarFields>, "tags" | "category" | "location" | "notes" | "links">;
export type RadarItem = Summary & Details;
export type RadarEntry = RadarItem & ReturnType<typeof radarPhase>;

const summary = `id, revision, title, dates, expiration,
  (extract(epoch from created_at) * 1000)::float8 AS created,
  (extract(epoch from archived_at) * 1000)::float8 AS archived`;
const details = "category, location, tags, notes, links";
const pageSize = 25;

async function query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  const connection = databaseConnection();
  if (!connection) throw new RadarError("unavailable");
  try {
    return (await neon(connection).query(sql, values)) as T[];
  } catch {
    throw new RadarError("unavailable");
  }
}

export async function radarSuggestions() {
  await requireSession("owner");
  const [row] = await query<{ categories: string[]; locations: string[]; tags: string[] }>(`
    SELECT ARRAY(SELECT min(category) FROM radar_items WHERE category <> ''
                 GROUP BY lower(category) ORDER BY lower(category)) AS categories,
           ARRAY(SELECT min(location) FROM radar_items WHERE location <> ''
                 GROUP BY lower(location) ORDER BY lower(location)) AS locations,
           ARRAY(SELECT min(tag) FROM radar_items, unnest(tags) tag
                 GROUP BY lower(tag) ORDER BY lower(tag)) AS tags`);
  return row;
}

export async function radarItem(id: string) {
  await requireSession("owner");
  const [item] = await query<RadarItem>(`SELECT ${summary}, ${details} FROM radar_items WHERE id = $1`, [
    radarId(id),
  ]);
  return item;
}

const groups = Object.keys(radarGroups);
const titles = new Intl.Collator("en", { sensitivity: "base", numeric: true });

async function readPage(view: RadarView, saved: string | undefined, now: number) {
  // Rank lightweight matches on the server. Notes and links only leave the
  // database for the current page, even when the search matches their text.
  const rows = await query<Summary>(
    `
    SELECT ${summary} FROM radar_items
    WHERE ($1 = '' OR lower(category) = lower($1))
      AND ($2 = '' OR EXISTS (SELECT FROM unnest(tags) tag WHERE lower(tag) = lower($2)))
      AND NOT EXISTS (
        SELECT FROM unnest($3::text[]) term
        WHERE strpos(lower(concat_ws(' ',title,category,location,notes,array_to_string(tags,' '),
          (SELECT string_agg(d->>'label',' ') FROM jsonb_array_elements(dates) d),
          (SELECT string_agg(l->>'label',' ') FROM jsonb_array_elements(links) l))),lower(term)) = 0
      )`,
    [view.category, view.tag, view.q.split(/\s+/).filter(Boolean)],
  );
  const counts = { all: 0, upcoming: 0, someday: 0, archive: 0 };
  const ranked = rows
    .map((row) => ({ ...row, ...radarPhase(row, now) }))
    .filter(({ group }) => {
      const tab = group === "current" ? "upcoming" : group;
      counts[tab]++;
      if (tab !== "archive") counts.all++;
      return view.tab === "all" ? tab !== "archive" : tab === view.tab;
    })
    .sort(
      (a, b) =>
        groups.indexOf(a.group) - groups.indexOf(b.group) ||
        a.rank - b.rank ||
        titles.compare(a.title, b.title) ||
        a.id.localeCompare(b.id),
    );

  const index = saved ? ranked.findIndex((row) => row.id === saved) : -1;
  const pages = Math.max(1, Math.ceil(ranked.length / pageSize));
  const page = index >= 0 ? Math.floor(index / pageSize) + 1 : Math.min(view.page, pages);
  const visible = ranked.slice((page - 1) * pageSize, page * pageSize);
  const fields = visible.length
    ? await query<Details & { id: string; revision: number }>(
        `SELECT id, revision, ${details} FROM radar_items WHERE id = ANY($1::uuid[])`,
        [visible.map((row) => row.id)],
      )
    : [];
  const byId = new Map(fields.map((row) => [row.id, row]));
  const items: RadarEntry[] = [];
  for (const row of visible) {
    const detail = byId.get(row.id);
    if (detail?.revision !== row.revision) return null;
    items.push({ ...row, ...detail });
  }
  return { items, counts, page, pages, found: index >= 0 };
}

export async function radarList(view: RadarView, saved?: string) {
  await requireSession("owner");
  const now = Date.now();
  // Retry once if a concurrent change invalidated the page between reads.
  const page = (await readPage(view, saved, now)) ?? (await readPage(view, saved, now));
  if (!page) throw new RadarError("unavailable");
  return { ...page, now };
}

// Overview needs every in-window milestone, independently of list pagination.
// Keep the database prefilter conservative. The shared expiration rule decides
// whether each candidate milestone still belongs in the agenda.
export async function radarMilestones(now: number, before: number) {
  await requireSession("owner");
  const rows = await query<RadarItem>(
    `SELECT ${summary}, ${details} FROM radar_items
     WHERE archived_at IS NULL AND EXISTS (
       SELECT FROM jsonb_array_elements(dates) d
       WHERE (d->>'until')::bigint > $1 AND (d->>'start')::bigint < $2
     )`,
    [now, before],
  );
  return rows.flatMap((item) => {
    const { active } = radarWindow(item, now);
    const dates = active.filter((date) => date.start < before);
    return dates.length ? [{ item, dates }] : [];
  });
}

export async function saveRadar(data: FormData) {
  await requireSession("owner");
  const id = radarId(data.get("id"));
  const create = data.get("operation") === "create";
  if (!create && data.get("operation") !== "edit") throw new RadarError("invalid");
  const item = radarFields(data);
  const values = [
    id,
    item.title,
    item.category,
    item.location,
    item.tags,
    item.notes,
    JSON.stringify(item.links),
    JSON.stringify(item.dates),
    item.expiration,
  ];

  const result = create
    ? await query(
        `INSERT INTO radar_items (id,title,category,location,tags,notes,links,dates,expiration)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING RETURNING id`,
        values,
      )
    : await query(
        `UPDATE radar_items SET title=$2,category=$3,location=$4,tags=$5,notes=$6,
        links=$7,dates=$8,expiration=$9,revision=revision+1,updated_at=now()
        WHERE id=$1 AND revision=$10 RETURNING id`,
        [...values, radarRevision(data)],
      );
  if (!result.length) throw new RadarError("conflict");
  return id;
}

export async function changeRadarState(data: FormData) {
  await requireSession("owner");
  const operation = data.get("operation");
  const values = [radarId(data.get("id")), radarRevision(data)];
  let result;
  if (operation === "delete" && data.get("confirm_delete") === "yes") {
    result = await query("DELETE FROM radar_items WHERE id=$1 AND revision=$2 RETURNING id", values);
  } else if (operation === "archive" || operation === "restore") {
    result = await query(
      `UPDATE radar_items SET archived_at=CASE WHEN $3 THEN now() ELSE NULL END,
      revision=revision+1,updated_at=now()
      WHERE id=$1 AND revision=$2 AND (archived_at IS NULL)=$3 RETURNING id`,
      [...values, operation === "archive"],
    );
  } else {
    throw new RadarError("invalid");
  }
  if (!result.length) throw new RadarError("conflict");
}
