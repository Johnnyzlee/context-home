import { getTranslations, useTranslations } from "@/lib/i18n/server";
import Link from "next/link";
import { CalendarRange, ChevronLeft, ChevronRight, Database, MessageSquareText, Plus } from "lucide-react";

import { DiaryCreateForm } from "@/components/diary-create-form";
import { DiaryEntryCard } from "@/components/diary-entry";
import { PageHeading } from "@/components/knowledge-ui";
import { requireSession } from "@/lib/auth-server";
import { dateKeyInHongKong } from "@/lib/calendar";
import { DiaryError, getDiaryPage, isDiaryStorageConfigured } from "@/lib/diary";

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

function archiveLabel(period: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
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
  const tr = useTranslations();
  return (
    <section className="knowledge-card diary-storage-card">
      <span className="diary-storage-icon" aria-hidden="true">
        <Database />
      </span>
      <div>
        <h2>{configured ? tr("Diary storage is not ready") : tr("Connect private diary storage")}</h2>
        <p>
          {configured
            ? tr(
                "The database connection exists, but the Diary tables could not be read. Apply the committed migration and try again.",
              )
            : tr(
                "Diary entries need durable private storage. Connect a Neon Postgres database before creating the first entry.",
              )}
        </p>
        <ol>
          <li>
            {tr("Create a dedicated Neon database and configure the server as described in the setup guide.")}
          </li>
          <li>
            {tr("Use a separate runtime account for")} <code>DATABASE_URL</code>.
          </li>
          <li>
            {tr("Run")} <code>npm run db:migrate</code>
            {tr(", then restart the app.")}
          </li>
        </ol>
      </div>
    </section>
  );
}

export default async function DiaryPage({ searchParams }: DiaryPageProps) {
  const tr = await getTranslations();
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
          eyebrow={tr("PRIVATE JOURNAL")}
          title={tr("Diary")}
          description={tr(
            "Write dated private entries and continue the conversation with messages to yourself.",
          )}
          actions={
            <span className="count-chip">
              <MessageSquareText aria-hidden="true" /> {tr("Owner view")}
            </span>
          }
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
          eyebrow={tr("PRIVATE JOURNAL")}
          title={tr("Diary")}
          description={tr(
            "Write dated private entries and continue the conversation with messages to yourself.",
          )}
          actions={
            <span className="count-chip">
              <MessageSquareText aria-hidden="true" /> {tr("Owner view")}
            </span>
          }
        />
        <DiaryStorageCard configured />
      </div>
    );
  }

  return (
    <div className="page-stack diary-page">
      <PageHeading
        eyebrow={tr("PRIVATE JOURNAL")}
        title={tr("Diary")}
        description={tr(
          "Write dated private entries and continue the conversation with messages to yourself. Entry dates and posting times stay independent.",
        )}
        actions={
          <span className="count-chip">
            <MessageSquareText aria-hidden="true" />
            {diary.totalCount} {diary.totalCount === 1 ? tr("entry") : tr("entries")}
          </span>
        }
      />

      {status && statusMessages[status] ? (
        <p className="diary-feedback diary-feedback-success" role="status">
          {tr(statusMessages[status])}
        </p>
      ) : null}
      {error && errorMessages[error] ? (
        <p className="diary-feedback diary-feedback-error" role="alert">
          {tr(errorMessages[error])}
        </p>
      ) : null}

      <details className="knowledge-card diary-composer" open={diary.totalCount === 0}>
        <summary>
          <Plus aria-hidden="true" /> {tr("New entry")}
        </summary>
        <DiaryCreateForm defaultDate={dateKeyInHongKong(new Date())} />
      </details>

      <section aria-label={tr("Diary archive")}>
        <div className="diary-toolbar">
          <form action="/diary" className="diary-filter-form" method="get">
            <label htmlFor="diary-period">
              <CalendarRange aria-hidden="true" /> {tr("Archive")}
            </label>
            <select id="diary-period" name="period" defaultValue={diary.period ?? ""}>
              <option value="">{tr("All dates")}</option>
              {diary.archivePeriods.map((archivePeriod) => (
                <option value={archivePeriod.period} key={archivePeriod.period}>
                  {archiveLabel(archivePeriod.period, tr.locale)} ({archivePeriod.count})
                </option>
              ))}
            </select>
            <button className="diary-button diary-button-secondary" type="submit">
              {tr("Filter")}
            </button>
            {diary.period ? (
              <Link className="diary-clear-filter" href="/diary">
                {tr("Clear")}
              </Link>
            ) : null}
          </form>
          <span className="diary-result-count">
            {diary.totalCount} {diary.totalCount === 1 ? tr("result") : tr("results")}
          </span>
        </div>

        {diary.entries.length > 0 ? (
          <div className="diary-entry-list">
            {diary.entries.map((entry) => (
              <DiaryEntryCard entry={entry} page={diary.page} period={diary.period} key={entry.id} />
            ))}
          </div>
        ) : (
          <div className="knowledge-card empty-state">
            <MessageSquareText aria-hidden="true" />
            <h2>{diary.period ? tr("No entries in this month") : tr("No diary entries yet")}</h2>
            <p>
              {diary.period
                ? tr("Clear the archive filter or choose another month.")
                : tr("Create an entry whenever you have something to leave for yourself.")}
            </p>
          </div>
        )}

        {diary.totalPages > 1 ? (
          <nav className="diary-pagination" aria-label={tr("Diary pages")}>
            {diary.page > 1 ? (
              <Link href={diaryHref(diary.page - 1, diary.period)} rel="prev">
                <ChevronLeft aria-hidden="true" /> {tr("Previous")}
              </Link>
            ) : (
              <span aria-disabled="true">
                <ChevronLeft aria-hidden="true" /> {tr("Previous")}
              </span>
            )}
            <strong>
              {tr("Page")} {diary.page} {tr("of")} {diary.totalPages}
            </strong>
            {diary.page < diary.totalPages ? (
              <Link href={diaryHref(diary.page + 1, diary.period)} rel="next">
                {tr("Next")} <ChevronRight aria-hidden="true" />
              </Link>
            ) : (
              <span aria-disabled="true">
                {tr("Next")} <ChevronRight aria-hidden="true" />
              </span>
            )}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
