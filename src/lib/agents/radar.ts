import "server-only";
import { reference } from "@/lib/agents/collections";
import { check } from "@/lib/agents/policy";
import { digest, type Agent, type Database } from "@/lib/agents/storage";
import { radarPhase, radarWindow } from "@/lib/radar-dates";
import type { RadarItem } from "@/lib/radar";

type Row = Omit<RadarItem, "revision">;

// Keep every saved milestone, including those hidden by an earlier cutoff.
export async function readRadar(db: Database, agent: Agent, limit: number, offset: number, at: Date) {
  check(agent.module_access.radar === "read", 404, "not_found");
  const { rows } = await db.query<Row>(
    `SELECT ${reference()} AS id, r.title, r.category, r.location, r.tags, r.notes, r.links,
            r.dates, r.expiration,
            (extract(epoch FROM r.created_at) * 1000)::float8 AS created,
            (extract(epoch FROM r.archived_at) * 1000)::float8 AS archived
       FROM radar_items r ORDER BY r.created_at DESC, r.id LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return rows.map((row) => projectRadar(row, at.getTime()));
}

function projectRadar(row: Row, now: number) {
  const { group, expired } = radarPhase(row, now);
  const { cutoff, active } = radarWindow(row, now);
  const { expiration, archived } = row;
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    location: row.location,
    tags: row.tags,
    notes: row.notes,
    links: row.links.map(({ label, href }) => ({ label, href })),
    status: group === "archive" ? (expired ? "expired" : "archived") : group,
    archivedAt: archived === null ? null : new Date(archived).toISOString(),
    expiration: expiration === "last" || expiration === "never" ? expiration : digest(expiration),
    expiresAt: cutoff ? new Date(cutoff.until).toISOString() : null,
    dates: row.dates.map((d) => ({
      id: digest(d.id),
      label: d.label,
      date: d.date,
      endDate: d.endDate,
      time: d.time,
      endTime: d.endTime,
      zone: d.zone,
      dayStartMs: d.dayStart,
      startMs: d.start,
      untilMs: d.until,
      active: active.includes(d),
    })),
  };
}
