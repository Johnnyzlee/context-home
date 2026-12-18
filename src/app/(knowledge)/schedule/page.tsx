import { getTranslations } from "@/lib/i18n/server";
import { CalendarClock, CalendarDays, DatabaseZap, Plus, Repeat2, Search } from "lucide-react";
import { PageHeading, SectionHeading } from "@/components/knowledge-ui";
import { ScheduleActions } from "@/components/schedule-completion-control";
import { RecurringScheduleEntryCard, ScheduleEntryCard } from "@/components/schedule-entry";
import { groupUpcomingScheduleEntries } from "@/lib/schedule-calendar";
import type { ScheduleItem } from "@/lib/schedule-format";
import { requireSession } from "@/lib/auth-server";
import { getScheduleView } from "@/lib/schedule-completion";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string; deleted?: string }>;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { q, error, deleted } = await searchParams;
  const search = typeof q === "string" ? q.trim().slice(0, 500) : "";
  const now = new Date();
  const view = await getScheduleView(now, search);
  if (!view.storageAvailable)
    return (
      <div className="page-stack">
        <PageHeading
          eyebrow={tr("PERSONAL PLANNING")}
          title={tr("Schedule")}
          description={tr("One-off plans and weekly commitments.")}
        />
        <div className="notice-banner" role="alert">
          <DatabaseZap />
          <div>
            <strong>{tr("Schedule unavailable")}</strong>
            <span>{tr("Saved entries cannot be loaded. Try again later.")}</span>
          </div>
        </div>
      </div>
    );
  const { upcomingEntries, pendingEntries, activeRecurringEntries, pastEntries, pastRecurringEntries } = view;
  const monthGroups = groupUpcomingScheduleEntries(upcomingEntries, now);
  const pastGroups = [
    { kind: "one-off", title: tr("One-off commitments"), entries: pastEntries, listClass: "schedule-list" },
    {
      kind: "recurring",
      title: tr("Recurring commitments"),
      entries: pastRecurringEntries,
      listClass: "recurring-schedule-grid",
    },
  ].filter((group) => group.entries.length > 0);
  const total =
    upcomingEntries.length +
    pendingEntries.length +
    activeRecurringEntries.length +
    pastEntries.length +
    pastRecurringEntries.length;
  function card(entry: ScheduleItem, past = false) {
    const completed = view.manualCompletionKeys.has(entry.kind + ":" + entry.id);
    const actions = (
      <ScheduleActions
        entry={entry}
        completed={completed}
        available={view.completionStorageAvailable}
        past={past}
      />
    );
    const headingLevel = past || "date" in entry ? 4 : 3;
    return entry.kind === "recurring" ? (
      <RecurringScheduleEntryCard
        key={entry.id}
        entry={entry}
        headingLevel={headingLevel}
        completionControl={actions}
      />
    ) : (
      <ScheduleEntryCard
        key={entry.id}
        entry={entry}
        headingLevel={headingLevel}
        completionControl={actions}
      />
    );
  }
  return (
    <div className="page-stack schedule-page">
      <PageHeading
        eyebrow={tr("PERSONAL PLANNING")}
        title={tr("Schedule")}
        description={tr("One-off plans, pending dates and weekly commitments.")}
        actions={
          <a className="diary-button diary-button-primary" href="/schedule/new">
            <Plus size={16} />
            {tr("Add schedule")}
          </a>
        }
      />
      <div className="schedule-toolbar">
        <form action="/schedule" role="search">
          <Search aria-hidden="true" size={16} />
          <input
            type="search"
            name="q"
            defaultValue={search}
            maxLength={500}
            aria-label={tr("Search schedules")}
            placeholder={tr("Search schedules, including past entries")}
          />
          <button type="submit">{tr("Search")}</button>
        </form>
        {search ? (
          <>
            <span>
              {total} {total === 1 ? tr("result") : tr("results")}
            </span>
            <a href="/schedule" className="text-link">
              {tr("Clear")}
            </a>
          </>
        ) : (
          <div className="schedule-counts">
            <a className="count-chip" href="#schedule-one-off">
              <CalendarDays />
              {upcomingEntries.length} {tr("one-off")}
            </a>
            <a className="count-chip" href="#schedule-pending">
              <CalendarClock />
              {pendingEntries.length} {tr.zh ? "项待定" : "pending"}
            </a>
            <a className="count-chip" href="#schedule-recurring">
              <Repeat2 />
              {activeRecurringEntries.length} {tr("recurring")}
            </a>
          </div>
        )}
      </div>
      {deleted === "1" && (
        <p role="status" className="inventory-success">
          {tr("Schedule deleted.")}
        </p>
      )}
      {error && (
        <p className="notice-banner" role="alert">
          {tr("Could not change completion. Review the latest entry and try again.")}
        </p>
      )}
      {!view.completionStorageAvailable && (
        <p className="notice-banner" role="alert">
          {tr("Manual completion is unavailable. Entries are grouped by date only.")}
        </p>
      )}
      {search && !total && (
        <p className="knowledge-card empty-state">{tr("No schedules match your search.")}</p>
      )}
      {(!search || upcomingEntries.length > 0) && (
        <section
          className="schedule-section"
          id="schedule-one-off"
          aria-label={tr("Upcoming one-off schedule")}
        >
          <SectionHeading title={tr("One-off commitments")} />
          <div className="schedule-month-groups">
            {monthGroups.map((group) => (
              <section
                className="schedule-month-group"
                key={group.key}
                aria-labelledby={"schedule-month-" + group.key}
              >
                <header className="schedule-month-heading">
                  <h3 id={"schedule-month-" + group.key}>
                    {tr.zh ? group.key.replace(/^(\d{4})-0?(\d{1,2})$/, "$1年$2月") : group.label}
                  </h3>
                  <span>
                    {group.entries.length} {group.entries.length === 1 ? tr("item") : tr("items")}
                  </span>
                </header>
                <div className="schedule-list">{group.entries.map((entry) => card(entry))}</div>
              </section>
            ))}
            {!upcomingEntries.length && (
              <p className="knowledge-card empty-state">{tr("No upcoming one-off commitments.")}</p>
            )}
          </div>
        </section>
      )}
      {(!search || pendingEntries.length > 0) && (
        <section className="schedule-section" id="schedule-pending" aria-label={tr("Pending dates")}>
          <SectionHeading
            title={tr("Pending dates")}
            description={tr("Keep a reminder here until you know the day.")}
            actions={
              <a href="/schedule/new?pending=1" className="diary-button diary-button-secondary">
                <Plus size={14} />
                {tr("Add reminder")}
              </a>
            }
          />
          <div className="schedule-list">{pendingEntries.map((entry) => card(entry))}</div>
        </section>
      )}
      {(!search || activeRecurringEntries.length > 0) && (
        <section className="schedule-section" id="schedule-recurring" aria-label={tr("Recurring schedule")}>
          <SectionHeading title={tr("Recurring commitments")} />
          <div className="recurring-schedule-grid">{activeRecurringEntries.map((entry) => card(entry))}</div>
          {!activeRecurringEntries.length && (
            <p className="knowledge-card empty-state">{tr("No active weekly commitments.")}</p>
          )}
        </section>
      )}
      {pastGroups.length > 0 && (
        <section className="schedule-section" aria-label={tr("Past commitments")}>
          <SectionHeading title={tr("Past commitments")} />
          {pastGroups.map(({ kind, title, entries, listClass }) => (
            <details
              key={kind}
              className="schedule-past"
              aria-label={tr.zh ? "过去的" + tr(title) : `Past ${kind} schedule`}
              open={!!search}
            >
              <summary>
                <h3>
                  {tr(title)} <span>({entries.length})</span>
                </h3>
              </summary>
              <div className={`${listClass} schedule-list-past`}>
                {entries.map((entry) => card(entry, true))}
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
