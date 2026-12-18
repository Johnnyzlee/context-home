import Link from "next/link";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Database,
  MessageSquareText,
  Plus,
} from "lucide-react";

import { DiaryCreateForm } from "@/components/diary-create-form";
import { DiaryEntryCard } from "@/components/diary-entry";
import { PageHeading } from "@/components/knowledge-ui";
import { requireSession } from "@/lib/auth-server";
import { dateKeyInHongKong } from "@/lib/calendar";
import {
  DiaryError,
  getDiaryPage,
  isDiaryStorageConfigured,
} from "@/lib/diary";

type DiaryPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const statusMessages: Record<string, string> = {
  "entry-created": "Diary entry created.",
  "entry-deleted": "Diary entry deleted.",
  "entry-updated": "Diary entry updated.",
  "message-created": "Message posted.",
  "message-deleted": "Message deleted.",
  "message-updated": "Message updated.",
};

const errorMessages: Record<string, string> = {
  conflict: "This item changed after the page loaded. Refresh and try again.",
  "date-exists": "A diary entry already exists for that date. Edit it or add a message instead.",
  "invalid-input": "Check the date and text, then try again.",
  "not-found": "That diary item no longer exists.",
  "storage-unavailable": "Diary storage is unavailable. Check the database connection and migration.",
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function requestedPage(value: string | undefined) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function archiveLabel(period: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
  }).format(new Date(`${period}-01T00:00:00Z`));
}

function diaryHref(page: number, period?: string) {
  const params = new URLSearchParams();

  if (period) {
    params.set("period", period);
  }

  if (page > 1) {
    params.set("page", String(page));
  }

  const query = params.size ? `?${params.toString()}` : "";
  return `/diary${query}`;
}

function DiaryStorageCard({ configured }: { configured: boolean }) {
  return (
    <section className="knowledge-card diary-storage-card">
      <span className="diary-storage-icon" aria-hidden="true"><Database /></span>
      <div>
        <h2>{configured ? "Diary storage is not ready" : "Connect private diary storage"}</h2>
        <p>
          {configured
            ? "The database connection exists, but the Diary tables could not be read. Apply the committed migration and try again."
            : "Diary entries need durable private storage. Connect a Neon Postgres database before creating the first entry."}
        </p>
        <ol>
          <li>Create a dedicated Neon database and configure the server as described in the setup guide.</li>
          <li>Use a separate runtime account for <code>DATABASE_URL</code>.</li>
          <li>Run <code>npm run db:migrate</code>, then restart the app.</li>
        </ol>
      </div>
    </section>
  );
}

export default async function DiaryPage({ searchParams }: DiaryPageProps) {
  await requireSession("owner");
  const params = await searchParams;
  const period = firstValue(params.period);
  const page = requestedPage(firstValue(params.page));
  const status = firstValue(params.status);
  const error = firstValue(params.error);
  const configured = isDiaryStorageConfigured();

  if (!configured) {
    return (
      <div className="page-stack">
        <PageHeading
          eyebrow="PRIVATE JOURNAL"
          title="Diary"
          description="Write dated private entries and continue the conversation with messages to yourself."
          actions={<span className="count-chip"><MessageSquareText aria-hidden="true" /> Owner view</span>}
        />
        <DiaryStorageCard configured={false} />
      </div>
    );
  }

  let diary;

  try {
    diary = await getDiaryPage({ page, period });
  } catch (storageError) {
    if (!(storageError instanceof DiaryError)) {
      console.error("[diary] Storage read failed.");
    }

    return (
      <div className="page-stack">
        <PageHeading
          eyebrow="PRIVATE JOURNAL"
          title="Diary"
          description="Write dated private entries and continue the conversation with messages to yourself."
          actions={<span className="count-chip"><MessageSquareText aria-hidden="true" /> Owner view</span>}
        />
        <DiaryStorageCard configured />
      </div>
    );
  }

  return (
    <div className="page-stack diary-page">
      <PageHeading
        eyebrow="PRIVATE JOURNAL"
        title="Diary"
        description="Write dated private entries and continue the conversation with messages to yourself. Entry dates and posting times stay independent."
        actions={
          <span className="count-chip">
            <MessageSquareText aria-hidden="true" />
            {diary.totalCount} {diary.totalCount === 1 ? "entry" : "entries"}
          </span>
        }
      />

      {status && statusMessages[status] ? (
        <p className="diary-feedback diary-feedback-success" role="status">
          {statusMessages[status]}
        </p>
      ) : null}
      {error && errorMessages[error] ? (
        <p className="diary-feedback diary-feedback-error" role="alert">
          {errorMessages[error]}
        </p>
      ) : null}

      <details className="knowledge-card diary-composer" open={diary.totalCount === 0}>
        <summary><Plus aria-hidden="true" /> New entry</summary>
        <DiaryCreateForm defaultDate={dateKeyInHongKong(new Date())} />
      </details>

      <section aria-label="Diary archive">
        <div className="diary-toolbar">
          <form action="/diary" className="diary-filter-form" method="get">
            <label htmlFor="diary-period"><CalendarRange aria-hidden="true" /> Archive</label>
            <select id="diary-period" name="period" defaultValue={diary.period ?? ""}>
              <option value="">All dates</option>
              {diary.archivePeriods.map((archivePeriod) => (
                <option value={archivePeriod.period} key={archivePeriod.period}>
                  {archiveLabel(archivePeriod.period)} ({archivePeriod.count})
                </option>
              ))}
            </select>
            <button className="diary-button diary-button-secondary" type="submit">Filter</button>
            {diary.period ? <Link className="diary-clear-filter" href="/diary">Clear</Link> : null}
          </form>
          <span className="diary-result-count">
            {diary.totalCount} {diary.totalCount === 1 ? "result" : "results"}
          </span>
        </div>

        {diary.entries.length > 0 ? (
          <div className="diary-entry-list">
            {diary.entries.map((entry) => (
              <DiaryEntryCard
                entry={entry}
                page={diary.page}
                period={diary.period}
                key={entry.id}
              />
            ))}
          </div>
        ) : (
          <div className="knowledge-card empty-state">
            <MessageSquareText aria-hidden="true" />
            <h2>{diary.period ? "No entries in this month" : "No diary entries yet"}</h2>
            <p>
              {diary.period
                ? "Clear the archive filter or choose another month."
                : "Create an entry whenever you have something to leave for yourself."}
            </p>
          </div>
        )}

        {diary.totalPages > 1 ? (
          <nav className="diary-pagination" aria-label="Diary pages">
            {diary.page > 1 ? (
              <Link href={diaryHref(diary.page - 1, diary.period)} rel="prev">
                <ChevronLeft aria-hidden="true" /> Previous
              </Link>
            ) : <span aria-disabled="true"><ChevronLeft aria-hidden="true" /> Previous</span>}
            <strong>Page {diary.page} of {diary.totalPages}</strong>
            {diary.page < diary.totalPages ? (
              <Link href={diaryHref(diary.page + 1, diary.period)} rel="next">
                Next <ChevronRight aria-hidden="true" />
              </Link>
            ) : <span aria-disabled="true">Next <ChevronRight aria-hidden="true" /></span>}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
