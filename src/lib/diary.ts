import "server-only";

import { randomUUID } from "node:crypto";

import { sqlClient as neon } from "@/lib/sql-client";

import { requireSession } from "@/lib/auth-server";
import { isIsoCalendarDate } from "@/lib/diary-format";
import { databaseConnection } from "@/lib/database-config";

export const DIARY_PAGE_SIZE = 10;
export const DIARY_ENTRY_MAX_LENGTH = 20_000;
export const DIARY_MESSAGE_MAX_LENGTH = 5_000;

export type DiaryMessage = {
  id: string;
  entryId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
};

export type DiaryEntry = {
  id: string;
  diaryDate: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  childRevision: number;
  messages: DiaryMessage[];
};

export type DiaryArchivePeriod = {
  period: string;
  count: number;
};

export type DiaryPage = {
  entries: DiaryEntry[];
  archivePeriods: DiaryArchivePeriod[];
  totalCount: number;
  totalPages: number;
  page: number;
  period?: string;
};

export type DiaryErrorCode =
  | "conflict"
  | "date-exists"
  | "invalid-input"
  | "not-found"
  | "storage-unavailable";

export class DiaryError extends Error {
  constructor(public readonly code: DiaryErrorCode) {
    super(code);
    this.name = "DiaryError";
  }
}

type EntryRow = {
  id: unknown;
  diary_date: unknown;
  child_revision: unknown;
  body: unknown;
  created_at: unknown;
  updated_at: unknown;
  revision: unknown;
};

type MessageRow = {
  id: unknown;
  entry_id: unknown;
  body: unknown;
  created_at: unknown;
  updated_at: unknown;
  revision: unknown;
};

type CountRow = { count: unknown };
type ArchiveRow = { period: unknown; count: unknown };

let sqlClient: ReturnType<typeof neon> | undefined;

function connectionString() {
  return databaseConnection();
}

export function isDiaryStorageConfigured() {
  return Boolean(connectionString());
}

function getSql() {
  const value = connectionString();

  if (!value) {
    throw new DiaryError("storage-unavailable");
  }

  sqlClient ??= neon(value);
  return sqlClient;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function normalizedBody(value: string, maximumLength: number) {
  const body = value.replace(/\r\n?/g, "\n").trim();

  if (!body || body.length > maximumLength) {
    throw new DiaryError("invalid-input");
  }

  return body;
}

function validRevision(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function asStorageError(error: unknown): never {
  if (error instanceof DiaryError) {
    throw error;
  }

  throw new DiaryError("storage-unavailable");
}

function isDiaryPeriod(value: string | undefined): value is string {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    return false;
  }

  const year = Number(value.slice(0, 4));
  return year >= 1900 && year <= 2100;
}

function nextPeriod(period: string) {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
}

function normalizeEntry(row: EntryRow, messages: DiaryMessage[]): DiaryEntry {
  return {
    id: String(row.id),
    diaryDate: String(row.diary_date),
    body: String(row.body),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    revision: Number(row.revision),
    childRevision: Number(row.child_revision),
    messages,
  };
}

function normalizeMessage(row: MessageRow): DiaryMessage {
  return {
    id: String(row.id),
    entryId: String(row.entry_id),
    body: String(row.body),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    revision: Number(row.revision),
  };
}

export async function getDiaryPage(input: {
  page?: number;
  period?: string;
}): Promise<DiaryPage> {
  await requireSession("owner");
  const sql = getSql();
  const period = isDiaryPeriod(input.period) ? input.period : undefined;
  const requestedPage =
    input.page && Number.isSafeInteger(input.page) && input.page > 0
      ? input.page
      : 1;
  const startDate = period ? `${period}-01` : undefined;
  const endDate = period ? nextPeriod(period) : undefined;

  try {
    const countRows = (
      period
        ? await sql.query(
            `SELECT count(*)::integer AS count
             FROM diary_entries
            WHERE diary_date >= $1::date AND diary_date < $2::date`,
            [startDate, endDate],
          )
        : await sql`SELECT count(*)::integer AS count FROM diary_entries`
    ) as CountRow[];
    const totalCount = Number(countRows[0]?.count ?? 0);
    const totalPages = Math.max(1, Math.ceil(totalCount / DIARY_PAGE_SIZE));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * DIARY_PAGE_SIZE;

    const [entryRows, archiveRows] = await Promise.all([
      period
        ? sql.query(
            `SELECT id, diary_date::text, body, created_at::text, updated_at::text, revision, child_revision
               FROM diary_entries
              WHERE diary_date >= $1::date AND diary_date < $2::date
              ORDER BY diary_date DESC, created_at DESC, id DESC
              LIMIT $3 OFFSET $4`,
            [startDate, endDate, DIARY_PAGE_SIZE, offset],
          )
        : sql.query(
            `SELECT id, diary_date::text, body, created_at::text, updated_at::text, revision, child_revision
               FROM diary_entries
              ORDER BY diary_date DESC, created_at DESC, id DESC
              LIMIT $1 OFFSET $2`,
            [DIARY_PAGE_SIZE, offset],
          ),
      sql`
        SELECT to_char(diary_date, 'YYYY-MM') AS period, count(*)::integer AS count
          FROM diary_entries
         GROUP BY period
         ORDER BY period DESC
      `,
    ]);
    const typedEntryRows = entryRows as EntryRow[];
    const entryIds = typedEntryRows.map((row) => String(row.id));
    const messageRows = entryIds.length
      ? ((await sql.query(
          `SELECT id, entry_id, body, created_at::text, updated_at::text, revision
             FROM diary_messages
            WHERE entry_id = ANY($1::uuid[])
            ORDER BY created_at ASC, id ASC`,
          [entryIds],
        )) as MessageRow[])
      : [];
    const messagesByEntry = new Map<string, DiaryMessage[]>();

    for (const row of messageRows) {
      const message = normalizeMessage(row);
      const existing = messagesByEntry.get(message.entryId) ?? [];
      existing.push(message);
      messagesByEntry.set(message.entryId, existing);
    }

    return {
      entries: typedEntryRows.map((row) =>
        normalizeEntry(row, messagesByEntry.get(String(row.id)) ?? []),
      ),
      archivePeriods: (archiveRows as ArchiveRow[]).map((row) => ({
        period: String(row.period),
        count: Number(row.count),
      })),
      totalCount,
      totalPages,
      page,
      period,
    };
  } catch (error) {
    asStorageError(error);
  }
}

export async function createDiaryEntry(input: {
  diaryDate: string;
  body: string;
}) {
  await requireSession("owner");

  if (!isIsoCalendarDate(input.diaryDate)) {
    throw new DiaryError("invalid-input");
  }

  const body = normalizedBody(input.body, DIARY_ENTRY_MAX_LENGTH);

  try {
    await getSql()`
      INSERT INTO diary_entries (id, diary_date, body)
      VALUES (${randomUUID()}, ${input.diaryDate}::date, ${body})
    `;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new DiaryError("date-exists");
    }

    asStorageError(error);
  }
}

export async function updateDiaryEntry(input: {
  id: string;
  diaryDate: string;
  body: string;
  revision: number;
}) {
  await requireSession("owner");

  if (
    !isUuid(input.id) ||
    !isIsoCalendarDate(input.diaryDate) ||
    !validRevision(input.revision)
  ) {
    throw new DiaryError("invalid-input");
  }

  const body = normalizedBody(input.body, DIARY_ENTRY_MAX_LENGTH);

  try {
    const rows = (await getSql()`
      UPDATE diary_entries
         SET diary_date = ${input.diaryDate}::date,
             body = ${body},
             updated_at = now(),
             revision = revision + 1
       WHERE id = ${input.id}::uuid AND revision = ${input.revision}
       RETURNING id
    `) as Record<string, unknown>[];

    if (rows.length === 0) {
      throw new DiaryError("conflict");
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new DiaryError("date-exists");
    }

    asStorageError(error);
  }
}

export async function deleteDiaryEntry(id: string, revision: number, childRevision: number) {
  await requireSession("owner");

  if (!isUuid(id) || !validRevision(revision) || !validRevision(childRevision)) {
    throw new DiaryError("invalid-input");
  }

  try {
    const rows = (await getSql()`
      DELETE FROM diary_entries
       WHERE id = ${id}::uuid AND revision = ${revision} AND child_revision = ${childRevision}
       RETURNING id
    `) as Record<string, unknown>[];

    if (rows.length === 0) {
      throw new DiaryError("conflict");
    }
  } catch (error) {
    asStorageError(error);
  }
}

export async function createDiaryMessage(input: {
  entryId: string;
  body: string;
}) {
  await requireSession("owner");

  if (!isUuid(input.entryId)) {
    throw new DiaryError("invalid-input");
  }

  const body = normalizedBody(input.body, DIARY_MESSAGE_MAX_LENGTH);

  try {
    const rows = (await getSql()`
      INSERT INTO diary_messages (id, entry_id, body)
      SELECT ${randomUUID()}, id, ${body}
        FROM diary_entries
       WHERE id = ${input.entryId}::uuid
       RETURNING id
    `) as Record<string, unknown>[];

    if (rows.length === 0) {
      throw new DiaryError("not-found");
    }
  } catch (error) {
    asStorageError(error);
  }
}

export async function updateDiaryMessage(input: {
  id: string;
  body: string;
  revision: number;
}) {
  await requireSession("owner");

  if (!isUuid(input.id) || !validRevision(input.revision)) {
    throw new DiaryError("invalid-input");
  }

  const body = normalizedBody(input.body, DIARY_MESSAGE_MAX_LENGTH);

  try {
    const rows = (await getSql()`
      UPDATE diary_messages
         SET body = ${body},
             updated_at = now(),
             revision = revision + 1
       WHERE id = ${input.id}::uuid AND revision = ${input.revision}
       RETURNING id
    `) as Record<string, unknown>[];

    if (rows.length === 0) {
      throw new DiaryError("conflict");
    }
  } catch (error) {
    asStorageError(error);
  }
}

export async function deleteDiaryMessage(id: string, revision: number) {
  await requireSession("owner");

  if (!isUuid(id) || !validRevision(revision)) {
    throw new DiaryError("invalid-input");
  }

  try {
    const rows = (await getSql()`
      DELETE FROM diary_messages
       WHERE id = ${id}::uuid AND revision = ${revision}
       RETURNING id
    `) as Record<string, unknown>[];

    if (rows.length === 0) {
      throw new DiaryError("conflict");
    }
  } catch (error) {
    asStorageError(error);
  }
}
