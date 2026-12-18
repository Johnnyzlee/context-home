import "server-only";
import { requireSession } from "@/lib/auth-server";
import { dateKeyInHongKong } from "@/lib/calendar";
import { collectionTitle, resources } from "@/lib/agents/collections";
import { environment, transaction } from "@/lib/agents/storage";

const labels = new Map([
  ["schedules", "Schedule"],
  ...resources().map(([path]) => [path, collectionTitle(path)] as const),
]);
type DailyRow = {
  id: string;
  name: string;
  removed: boolean;
  action: string;
  snapshot_fields: string[];
  calls: number;
  proposed: number;
  records: number;
};
type Summary = {
  id: string;
  name: string;
  removed: boolean;
  calls: number;
  proposed: number;
  returned: Map<string, number>;
};

// Reuse audit metadata. No business records, API keys or additional logs.
// Count responses with the grants in force then, even if they changed later.
export async function todaysActivity() {
  await requireSession("owner");
  const date = dateKeyInHongKong(new Date());
  const rows = await transaction(
    async (db) =>
      (
        await db.query<DailyRow>(
          `SELECT a.id, a.name, a.retired_at IS NOT NULL AS removed, l.action,
            CASE WHEN l.action='Read snapshot' THEN l.fields ELSE '{}'::text[] END AS snapshot_fields,
            count(*)::int AS calls, count(*) FILTER (WHERE l.result='pending')::int AS proposed,
            coalesce(sum(l.item_count) FILTER (WHERE l.http_method='GET' AND l.http_status=200),0)::float8 AS records
       FROM workspace_agents a JOIN agent_activity l ON l.agent_id=a.id
      WHERE a.environment=$1 AND l.actor='agent' AND l.http_method IS NOT NULL
        AND l.occurred_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Hong_Kong')
        AND l.occurred_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Hong_Kong')
      GROUP BY a.id, a.name, a.retired_at, l.action, snapshot_fields
      ORDER BY lower(a.name), a.id, l.action`,
          [environment(), date],
        )
      ).rows,
  );
  const byId = new Map<string, Summary>();
  for (const row of rows) {
    const { id, name, removed, calls, proposed, records, action } = row;
    const agent = byId.get(id) ?? {
      id,
      name,
      removed,
      calls: 0,
      proposed: 0,
      returned: new Map<string, number>(),
    };
    byId.set(id, agent);
    agent.calls += calls;
    agent.proposed += proposed;
    if (!records) continue;
    function add(label: string, count: number) {
      if (count > 0) agent.returned.set(label, (agent.returned.get(label) ?? 0) + count);
    }
    if (action === "Read snapshot") {
      // Snapshot audit fields contain one "collection · count" per collection,
      // followed by optional field names. Grouped rows have identical counts.
      let counted = 0;
      for (const field of row.snapshot_fields) {
        const match = /^([a-z/]+) · (\d+)$/.exec(field);
        if (!match) continue;
        const count = Number(match[2]) * calls;
        add(labels.get(match[1]) ?? "Other", count);
        counted += count;
      }
      add("Other", records - counted);
    } else {
      add(action === "Read schedules" ? "Schedule" : action.replace(/^Read /, ""), records);
    }
  }
  return { date, agents: Array.from(byId.values()) };
}
