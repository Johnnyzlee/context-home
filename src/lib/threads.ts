import "server-only";

import { randomUUID } from "node:crypto";
import { sqlClient as neon } from "@/lib/sql-client";

import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import { isContentFormat, threadExcerpt, type ContentFormat } from "@/lib/thread-markdown";
import {
  isThreadId, isThreadKind, isThreadStatus, threadDate, threadOrder,
  THREAD_EVENT_PAGE_SIZE, THREAD_PAGE_SIZE,
  type ThreadKind, type ThreadStatus,
} from "@/lib/thread-format";

export type ThreadTag = { id: string; name: string };
export type WorkspaceThread = {
  id: string; title: string; description: string; contentFormat: ContentFormat; status: ThreadStatus;
  reviewOn: string | null; createdAt: string; updatedAt: string; revision: number;
  tags: ThreadTag[]; latest: string; eventCount: number; commentCount: number;
};
export type ThreadComment = {
  id: string; eventId: string; body: string; contentFormat: ContentFormat; createdAt: string; updatedAt: string; revision: number;
};
export type ThreadEvent = {
  id: string; kind: ThreadKind | "status"; title: string; eventDate: string | null; body: string; contentFormat: ContentFormat;
  fromStatus: ThreadStatus | null; toStatus: ThreadStatus | null;
  createdAt: string; updatedAt: string; revision: number; childRevision: number; comments: ThreadComment[];
};
export class ThreadError extends Error {
  constructor(public readonly code: "invalid-input" | "not-found" | "conflict" | "storage-unavailable" | "status-unchanged") {
    super(code);
    this.name = "ThreadError";
  }
}

type Row = Record<string, unknown>;
let sqlClient: ReturnType<typeof neon> | undefined;
function sql() {
  const connection = databaseConnection();
  if (!connection) throw new ThreadError("storage-unavailable");
  return sqlClient ??= neon(connection);
}
async function query(source: string, parameters: unknown[] = []): Promise<Row[]> {
  try { return await sql().query(source, parameters) as Row[]; }
  catch { throw new ThreadError("storage-unavailable"); }
}
function id(value: string) {
  if (!isThreadId(value)) throw new ThreadError("invalid-input");
  return value;
}
function revision(value: number) {
  if (!Number.isSafeInteger(value) || value < 1) throw new ThreadError("invalid-input");
  return value;
}
function text(value: string, max: number, required = false) {
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if ((required && !normalized) || normalized.length > max || normalized.includes("\0")) throw new ThreadError("invalid-input");
  return normalized;
}
function contentFormat(value: string = "markdown"): ContentFormat {
  if (!isContentFormat(value)) throw new ThreadError("invalid-input");
  return value;
}
function optionalDate(value: string) {
  if (!value) return null;
  if (!threadDate(value)) throw new ThreadError("invalid-input");
  return value;
}
function changed(rows: Row[], code: "conflict" | "not-found" = "conflict") {
  if (!rows.length) throw new ThreadError(code);
  return String(rows[0].id);
}
function normalizeThread(row: Row): WorkspaceThread {
  return {
    id: String(row.id), title: String(row.title), description: String(row.description), contentFormat: row.content_format as ContentFormat,
    status: row.status as ThreadStatus, reviewOn: row.review_on ? String(row.review_on) : null,
    createdAt: String(row.created_at), updatedAt: String(row.updated_at), revision: Number(row.revision),
    tags: row.tags as ThreadTag[], latest: threadExcerpt(String(row.latest ?? ""), row.latest_format === "markdown" ? "markdown" : "plain", 180),
    eventCount: Number(row.event_count ?? 0), commentCount: Number(row.comment_count ?? 0),
  };
}
const threadColumns = `t.id, t.title, t.description, t.content_format, t.status, t.review_on::text,
  t.created_at::text, t.updated_at::text, t.revision,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) ORDER BY lower(g.name))
    FROM thread_tag_assignments a JOIN thread_tags g ON g.id = a.tag_id WHERE a.thread_id = t.id), '[]'::jsonb) AS tags`;
const indexColumns = `${threadColumns},
  COALESCE((SELECT COALESCE(NULLIF(e.title, ''), e.body) FROM thread_events e
    WHERE e.thread_id = t.id AND e.kind <> 'status' ORDER BY e.created_at DESC, e.id DESC LIMIT 1), t.description) AS latest,
  COALESCE((SELECT CASE WHEN e.title <> '' THEN 'plain' ELSE e.content_format END FROM thread_events e
    WHERE e.thread_id = t.id AND e.kind <> 'status' ORDER BY e.created_at DESC, e.id DESC LIMIT 1), t.content_format) AS latest_format,
  (SELECT count(*) FROM thread_events e WHERE e.thread_id = t.id AND e.kind <> 'status') AS event_count,
  (SELECT count(*) FROM thread_comments c JOIN thread_events e ON e.id = c.event_id WHERE e.thread_id = t.id) AS comment_count`;
const tagFilter = `(NOT $1::boolean OR CASE
  WHEN EXISTS (SELECT 1 FROM thread_tag_assignments a WHERE a.thread_id = t.id)
  THEN NOT EXISTS (SELECT 1 FROM thread_tag_assignments a WHERE a.thread_id = t.id AND NOT (a.tag_id = ANY($2::uuid[])))
  ELSE $3::boolean END)`;
async function tags() {
  // Usage across every status controls availability, independently of the
  // current filters. Retain definitions so open forms and reused names stay valid.
  return (await query(`SELECT g.id, g.name FROM thread_tags g
    WHERE EXISTS (SELECT 1 FROM thread_tag_assignments a WHERE a.tag_id = g.id)
    ORDER BY lower(g.name), g.id`)) as ThreadTag[];
}

export async function getThreadIndex(input: {
  filtered?: boolean; selectedTags?: string[]; showUntagged?: boolean; state?: string; page?: number;
}) {
  await requireSession("owner");
  const allTags = await tags();
  const selected = [...new Set(input.selectedTags ?? [])].filter(isThreadId).slice(0, 200);
  const filtered = Boolean(input.filtered) && !(Boolean(input.showUntagged) && allTags.every(tag => selected.includes(tag.id)));
  const parameters = [filtered, selected, Boolean(input.showUntagged)];
  const state = input.state && isThreadStatus(input.state) ? input.state : "open";
  const counts = await query(`SELECT status, count(*)::integer AS count FROM workspace_threads t WHERE ${tagFilter} GROUP BY status`, parameters);
  const closedCount = Number(counts.find(row => row.status === "closed")?.count ?? 0);
  const total = counts.filter(row => state === "open" ? row.status !== "closed" : row.status === state).reduce((sum, row) => sum + Number(row.count), 0);
  const totalPages = Math.max(1, Math.ceil(total / THREAD_PAGE_SIZE));
  const page = Math.min(Math.max(1, Number.isSafeInteger(input.page) ? input.page! : 1), totalPages);
  const [rows, closed] = await Promise.all([
    query(`SELECT ${indexColumns} FROM workspace_threads t WHERE ${tagFilter}
      AND (($4 = 'open' AND t.status <> 'closed') OR t.status = $4)
      ORDER BY t.updated_at DESC, t.id DESC LIMIT $5 OFFSET $6`, [...parameters, state, THREAD_PAGE_SIZE, (page - 1) * THREAD_PAGE_SIZE]),
    state === "open" && closedCount ? query(`SELECT ${indexColumns} FROM workspace_threads t WHERE ${tagFilter}
      AND t.status = 'closed' ORDER BY t.updated_at DESC, t.id DESC LIMIT 10`, parameters) : Promise.resolve([]),
  ]);
  return { threads: rows.map(normalizeThread), closed: closed.map(normalizeThread), closedCount,
    tags: allTags, total, page, totalPages, state, selected, filtered, showUntagged: !filtered || Boolean(input.showUntagged) };
}

export async function getThreadDetail(threadId: string, input: { page?: number; order?: string; focusEventId?: string } = {}) {
  await requireSession("owner");
  if (!isThreadId(threadId)) throw new ThreadError("not-found");
  const rows = await query(`SELECT ${threadColumns} FROM workspace_threads t WHERE t.id = $1::uuid`, [threadId]);
  if (!rows.length) throw new ThreadError("not-found");
  const count = Number((await query("SELECT count(*) AS count FROM thread_events WHERE thread_id = $1::uuid", [threadId]))[0].count);
  const totalPages = Math.max(1, Math.ceil(count / THREAD_EVENT_PAGE_SIZE));
  let page = Math.min(Math.max(1, Number.isSafeInteger(input.page) ? input.page! : 1), totalPages);
  const order = threadOrder(input.order);
  const direction = order.endsWith("-asc") ? "ASC" : "DESC";
  // Only fixed expressions and validated directions enter SQL. Qualify columns
  // so ORDER BY uses timestamps, not the SELECT list's text aliases.
  const dateOrder = order.startsWith("date-")
    ? `COALESCE(e.event_date, (e.created_at AT TIME ZONE 'Asia/Hong_Kong')::date) ${direction}, ` : "";
  const orderBy = `${dateOrder}e.updated_at ${direction}, e.created_at ${direction}, e.id ${direction}`;
  if (input.focusEventId && isThreadId(input.focusEventId)) {
    const position = await query(`SELECT position FROM (
      SELECT e.id, row_number() OVER (ORDER BY ${orderBy}) AS position
      FROM thread_events e WHERE e.thread_id = $1::uuid
    ) ranked WHERE id = $2::uuid`, [threadId, input.focusEventId]);
    if (position.length) page = Math.ceil(Number(position[0].position) / THREAD_EVENT_PAGE_SIZE);
  }
  const [events, allTags] = await Promise.all([
    query(`SELECT id, kind, title, event_date::text, body, content_format, from_status, to_status, created_at::text, updated_at::text, revision, child_revision
      FROM thread_events e WHERE e.thread_id = $1::uuid ORDER BY ${orderBy} LIMIT $2 OFFSET $3`,
    [threadId, THREAD_EVENT_PAGE_SIZE, (page - 1) * THREAD_EVENT_PAGE_SIZE]), tags(),
  ]);
  const comments = events.length ? await query(`SELECT c.id, c.event_id, c.body, c.content_format, c.created_at::text, c.updated_at::text, c.revision
    FROM thread_comments c JOIN thread_events e ON e.id = c.event_id
    WHERE e.thread_id = $1::uuid AND c.event_id = ANY($2::uuid[]) ORDER BY c.created_at, c.id`, [threadId, events.map(event => event.id)]) : [];
  return { thread: normalizeThread(rows[0]), tags: allTags, count, page, totalPages,
    events: events.map((event): ThreadEvent => ({
      id: String(event.id), kind: event.kind as ThreadEvent["kind"], title: String(event.title),
      eventDate: event.event_date ? String(event.event_date) : null, body: String(event.body), contentFormat: event.content_format as ContentFormat,
      fromStatus: event.from_status as ThreadStatus | null, toStatus: event.to_status as ThreadStatus | null,
      createdAt: String(event.created_at), updatedAt: String(event.updated_at), revision: Number(event.revision), childRevision: Number(event.child_revision),
      comments: comments.filter(comment => comment.event_id === event.id).map(comment => ({
        id: String(comment.id), eventId: String(comment.event_id), body: String(comment.body), contentFormat: comment.content_format as ContentFormat,
        createdAt: String(comment.created_at), updatedAt: String(comment.updated_at), revision: Number(comment.revision),
      })),
    })),
  };
}

async function validateTags(tagIds: string[], newName: string) {
  const selected = [...new Set(tagIds.map(id))];
  const name = text(newName, 30);
  if (selected.length > 12 || /[\r\n]/.test(name) || /^(all|untagged)$/i.test(name)) throw new ThreadError("invalid-input");
  const existing = await query("SELECT id, name FROM thread_tags WHERE id = ANY($1::uuid[]) OR lower(name) = lower($2)", [selected, name]);
  if (selected.some(value => !existing.some(row => row.id === value))) throw new ThreadError("invalid-input");
  const alreadySelected = existing.some(row => String(row.name).toLowerCase() === name.toLowerCase() && selected.includes(String(row.id)));
  if (name && !alreadySelected && selected.length === 12) throw new ThreadError("invalid-input");
  return { selected, name };
}

export async function createThread(input: { title: string; description: string; tagIds: string[]; newTag: string; contentFormat?: string }) {
  await requireSession("owner");
  const title = text(input.title, 160, true);
  const description = text(input.description, 5000);
  const { selected, name } = await validateTags(input.tagIds, input.newTag);
  const threadId = randomUUID();
  await query(`WITH created AS (
    INSERT INTO workspace_threads (id, title, description, content_format) VALUES ($1::uuid, $2, $3, $7) RETURNING id
  ), new_tag AS (
    INSERT INTO thread_tags (id, name) SELECT $4::uuid, $5 FROM created WHERE $5 <> ''
    ON CONFLICT (lower(name)) DO UPDATE SET name = thread_tags.name RETURNING id
  ), picked AS (SELECT id FROM thread_tags WHERE id = ANY($6::uuid[]) UNION SELECT id FROM new_tag)
  INSERT INTO thread_tag_assignments (thread_id, tag_id) SELECT created.id, picked.id FROM created CROSS JOIN picked`,
  [threadId, title, description, randomUUID(), name, selected, contentFormat(input.contentFormat)]);
  return threadId;
}

export async function updateThread(input: { threadId: string; title: string; description: string; revision: number; contentFormat?: string }) {
  await requireSession("owner");
  changed(await query(`UPDATE workspace_threads SET title = $3, description = $4, content_format = $5, updated_at = now(), revision = revision + 1
    WHERE id = $1::uuid AND revision = $2 RETURNING id`,
  [id(input.threadId), revision(input.revision), text(input.title, 160, true), text(input.description, 5000), contentFormat(input.contentFormat)]));
}

export async function changeThreadStatus(input: { threadId: string; status: string; reviewOn: string; note: string; revision: number }) {
  await requireSession("owner");
  if (!isThreadStatus(input.status)) throw new ThreadError("invalid-input");
  const reviewOn = input.status === "on-hold" ? optionalDate(input.reviewOn) : null;
  const threadId = id(input.threadId);
  const expectedRevision = revision(input.revision);
  const note = text(input.note, 2000);
  if (note) {
    const previous = await query("SELECT status FROM workspace_threads WHERE id = $1::uuid AND revision = $2", [threadId, expectedRevision]);
    if (!previous.length) throw new ThreadError("conflict");
    if (previous[0].status === input.status) throw new ThreadError("status-unchanged");
  }
  changed(await query(`WITH previous AS (
    SELECT id, status FROM workspace_threads WHERE id = $1::uuid AND revision = $2 FOR UPDATE
  ), updated AS (
    UPDATE workspace_threads t SET status = $3, review_on = $4::date, updated_at = now(), revision = revision + 1
    FROM previous p WHERE t.id = p.id RETURNING t.id
  ), recorded AS (
    INSERT INTO thread_events (id, thread_id, kind, body, from_status, to_status)
    SELECT $5::uuid, u.id, 'status', $6, p.status, $3 FROM updated u JOIN previous p ON p.id = u.id WHERE p.status <> $3
  ) SELECT id FROM updated`,
  [threadId, expectedRevision, input.status, reviewOn, randomUUID(), note]));
}

export async function setThreadTags(input: { threadId: string; tagIds: string[]; newTag: string; revision: number }) {
  await requireSession("owner");
  id(input.threadId); revision(input.revision);
  const { selected, name } = await validateTags(input.tagIds, input.newTag);
  changed(await query(`WITH updated AS (
    UPDATE workspace_threads SET updated_at = now(), revision = revision + 1 WHERE id = $1::uuid AND revision = $2 RETURNING id
  ), new_tag AS (
    INSERT INTO thread_tags (id, name) SELECT $3::uuid, $4 FROM updated WHERE $4 <> ''
    ON CONFLICT (lower(name)) DO UPDATE SET name = thread_tags.name RETURNING id
  ), picked AS (SELECT id FROM thread_tags WHERE id = ANY($5::uuid[]) UNION SELECT id FROM new_tag),
  removed AS (
    DELETE FROM thread_tag_assignments WHERE thread_id IN (SELECT id FROM updated) AND tag_id NOT IN (SELECT id FROM picked)
  ), added AS (
    INSERT INTO thread_tag_assignments (thread_id, tag_id) SELECT u.id, p.id FROM updated u CROSS JOIN picked p ON CONFLICT DO NOTHING
  ) SELECT id FROM updated`, [input.threadId, input.revision, randomUUID(), name, selected]));
}

export async function deleteThread(input: { threadId: string; revision: number }) {
  await requireSession("owner");
  changed(await query("DELETE FROM workspace_threads WHERE id = $1::uuid AND revision = $2 RETURNING id", [id(input.threadId), revision(input.revision)]));
}

function eventFields(input: { kind: string; title: string; eventDate: string; body: string; contentFormat?: string }) {
  if (!isThreadKind(input.kind)) throw new ThreadError("invalid-input");
  return [input.kind, text(input.title, 160), optionalDate(input.eventDate), text(input.body, 20_000, true), contentFormat(input.contentFormat)];
}

export async function createThreadEvent(input: { threadId: string; kind: string; title: string; eventDate: string; body: string; contentFormat?: string }) {
  await requireSession("owner");
  const eventId = randomUUID();
  changed(await query(`WITH created AS (
    INSERT INTO thread_events (id, thread_id, kind, title, event_date, body, content_format)
    SELECT $2::uuid, id, $3, $4, $5::date, $6, $7 FROM workspace_threads WHERE id = $1::uuid RETURNING thread_id
  ) UPDATE workspace_threads SET updated_at = now(), revision = revision + 1 WHERE id IN (SELECT thread_id FROM created) RETURNING id`,
  [id(input.threadId), eventId, ...eventFields(input)]), "not-found");
  return eventId;
}

export async function updateThreadEvent(input: { threadId: string; eventId: string; revision: number; kind: string; title: string; eventDate: string; body: string; contentFormat?: string }) {
  await requireSession("owner");
  changed(await query(`WITH updated AS (
    UPDATE thread_events SET kind = $4, title = $5, event_date = $6::date, body = $7, content_format = $8, updated_at = now(), revision = revision + 1
    WHERE thread_id = $1::uuid AND id = $2::uuid AND revision = $3 AND kind <> 'status' RETURNING thread_id
  ) UPDATE workspace_threads SET updated_at = now(), revision = revision + 1 WHERE id IN (SELECT thread_id FROM updated) RETURNING id`,
  [id(input.threadId), id(input.eventId), revision(input.revision), ...eventFields(input)]));
}

export async function deleteThreadEvent(input: { threadId: string; eventId: string; revision: number; childRevision: number }) {
  await requireSession("owner");
  changed(await query(`WITH removed AS (
    DELETE FROM thread_events WHERE thread_id = $1::uuid AND id = $2::uuid AND revision = $3 AND child_revision = $4 AND kind <> 'status' RETURNING thread_id
  ) UPDATE workspace_threads SET updated_at = now(), revision = revision + 1 WHERE id IN (SELECT thread_id FROM removed) RETURNING id`,
  [id(input.threadId), id(input.eventId), revision(input.revision), revision(input.childRevision)]));
}

export async function createThreadComment(input: { threadId: string; eventId: string; body: string; contentFormat?: string }) {
  await requireSession("owner");
  changed(await query(`WITH created AS (
    INSERT INTO thread_comments (id, event_id, body, content_format)
    SELECT $3::uuid, id, $4, $5 FROM thread_events WHERE thread_id = $1::uuid AND id = $2::uuid AND kind <> 'status' RETURNING event_id
  ) UPDATE workspace_threads SET updated_at = now(), revision = revision + 1 WHERE id = $1::uuid AND EXISTS (SELECT 1 FROM created) RETURNING id`,
  [id(input.threadId), id(input.eventId), randomUUID(), text(input.body, 5000, true), contentFormat(input.contentFormat)]), "not-found");
}

export async function updateThreadComment(input: { threadId: string; eventId: string; commentId: string; revision: number; body: string; contentFormat?: string }) {
  await requireSession("owner");
  changed(await query(`WITH updated AS (
    UPDATE thread_comments c SET body = $5, content_format = $6, updated_at = now(), revision = c.revision + 1
    FROM thread_events e WHERE c.id = $3::uuid AND c.revision = $4 AND c.event_id = e.id AND e.id = $2::uuid AND e.thread_id = $1::uuid RETURNING c.id
  ) UPDATE workspace_threads SET updated_at = now(), revision = revision + 1 WHERE id = $1::uuid AND EXISTS (SELECT 1 FROM updated) RETURNING id`,
  [id(input.threadId), id(input.eventId), id(input.commentId), revision(input.revision), text(input.body, 5000, true), contentFormat(input.contentFormat)]));
}

export async function deleteThreadComment(input: { threadId: string; eventId: string; commentId: string; revision: number }) {
  await requireSession("owner");
  changed(await query(`WITH removed AS (
    DELETE FROM thread_comments c USING thread_events e WHERE c.id = $3::uuid AND c.revision = $4
    AND c.event_id = e.id AND e.id = $2::uuid AND e.thread_id = $1::uuid RETURNING c.id
  ) UPDATE workspace_threads SET updated_at = now(), revision = revision + 1 WHERE id = $1::uuid AND EXISTS (SELECT 1 FROM removed) RETURNING id`,
  [id(input.threadId), id(input.eventId), id(input.commentId), revision(input.revision)]));
}
