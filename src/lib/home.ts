import "server-only";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection, siteEnvironment } from "@/lib/database-config";
import { sqlClient } from "@/lib/sql-client";
import { threadExcerpt } from "@/lib/thread-markdown";

export async function latestThreadEvent() {
  await requireSession("owner");
  const url = databaseConnection();
  if (!url) return;
  const [row] = await sqlClient(url).query(
    `SELECT t.id, t.title, e.id AS event, e.body, e.content_format
       FROM workspace_threads t JOIN thread_events e ON e.thread_id = t.id
      WHERE t.status = 'active' AND e.kind <> 'status'
      ORDER BY e.created_at DESC, e.id DESC LIMIT 1`,
  );
  if (row)
    return {
      id: String(row.id),
      title: String(row.title),
      event: String(row.event),
      excerpt: threadExcerpt(
        String(row.body),
        row.content_format === "markdown" ? "markdown" : "plain",
        190,
      ),
    };
}

// Only the first pending Schedule creation. Do not pull the bodies of
// unrelated requests (for example, Diary drafts) onto the home page.
export async function nextScheduleProposal() {
  await requireSession("owner");
  const url = databaseConnection();
  const environment = siteEnvironment();
  if (!url || !environment) return;
  const [row] = await sqlClient(url).query(
    `SELECT a.id, a.name, r.proposal->>'title' AS title, r.proposal->>'date' AS date,
            r.proposal->>'time' AS time, r.proposal->>'location' AS location
       FROM agent_requests r JOIN workspace_agents a ON r.agent_id = a.id
      WHERE a.environment = $1 AND a.retired_at IS NULL
        AND r.state = 'pending' AND r.resource = 'schedules' AND r.operation = 'create'
      ORDER BY r.created_at, r.request_id LIMIT 1`,
    [environment],
  );
  if (row)
    return {
      id: String(row.id),
      name: String(row.name),
      title: String(row.title),
      date: String(row.date),
      time: row.time ? String(row.time) : "",
      location: row.location ? String(row.location) : "",
    };
}
