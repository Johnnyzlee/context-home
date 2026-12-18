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
  await requireSession("owner");
  const { q, error, deleted } = await searchParams;
  const search = typeof q === "string" ? q.trim().slice(0, 500) : "";
  const now = new Date();
  const view = await getScheduleView(now, search);
  if (!view.storageAvailable)
    return (
      <div className="page-stack">
        <PageHeading
          eyebrow="PERSONAL PLANNING"
          title="Schedule"
          description="One-off plans and weekly commitments."
        />
        <div className="notice-banner" role="alert">
          <DatabaseZap />
          <div>
            <strong>Schedule unavailable</strong>
            <span>Saved entries cannot be loaded. Try again later.</span>
          </div>
        </div>
      </div>
    );
  const { upcomingEntries, pendingEntries, activeRecurringEntries, pastEntries, pastRecurringEntries } = view;
  const monthGroups = groupUpcomingScheduleEntries(upcomingEntries, now);
  const pastGroups = [
    { kind: "one-off", title: "One-off commitments", entries: pastEntries, listClass: "schedule-list" },
    {
      kind: "recurring",
      title: "Recurring commitments",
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
      <ScheduleEntryCard key={entry.id} entry={entry} headingLevel={headingLevel} completionControl={actions} />
    );
  }
  return (
    <div className="page-stack schedule-page">
      <PageHeading
        eyebrow="PERSONAL PLANNING"
        title="Schedule"
        description="One-off plans, pending dates and weekly commitments."
        actions={
          <a className="diary-button diary-button-primary" href="/schedule/new">
            <Plus size={16} />
            Add schedule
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
            aria-label="Search schedules"
            placeholder="Search schedules, including past entries"
          />
          <button type="submit">Search</button>
        </form>
        {search ? (
          <>
            <span>
              {total} {total === 1 ? "result" : "results"}
            </span>
            <a href="/schedule" className="text-link">
              Clear
            </a>
          </>
        ) : (
          <div className="schedule-counts">
            <a className="count-chip" href="#schedule-one-off">
              <CalendarDays />
              {upcomingEntries.length} one-off
            </a>
            <a className="count-chip" href="#schedule-pending">
              <CalendarClock />
              {pendingEntries.length} pending
            </a>
            <a className="count-chip" href="#schedule-recurring">
              <Repeat2 />
              {activeRecurringEntries.length} recurring
            </a>
          </div>
        )}
      </div>
      {deleted === "1" && (
        <p role="status" className="inventory-success">
          Schedule deleted.
        </p>
      )}
      {error && (
        <p className="notice-banner" role="alert">
          Could not change completion. Review the latest entry and try again.
        </p>
      )}
      {!view.completionStorageAvailable && (
        <p className="notice-banner" role="alert">
          Manual completion is unavailable. Entries are grouped by date only.
        </p>
      )}
      {search && !total && <p className="knowledge-card empty-state">No schedules match your search.</p>}
      {(!search || upcomingEntries.length > 0) && (
        <section className="schedule-section" id="schedule-one-off" aria-label="Upcoming one-off schedule">
          <SectionHeading title="One-off commitments" />
          <div className="schedule-month-groups">
            {monthGroups.map((group) => (
              <section
                className="schedule-month-group"
                key={group.key}
                aria-labelledby={"schedule-month-" + group.key}
              >
                <header className="schedule-month-heading">
                  <h3 id={"schedule-month-" + group.key}>{group.label}</h3>
                  <span>
                    {group.entries.length} {group.entries.length === 1 ? "item" : "items"}
                  </span>
                </header>
                <div className="schedule-list">{group.entries.map((entry) => card(entry))}</div>
              </section>
            ))}
            {!upcomingEntries.length && (
              <p className="knowledge-card empty-state">No upcoming one-off commitments.</p>
            )}
          </div>
        </section>
      )}
      {(!search || pendingEntries.length > 0) && (
        <section className="schedule-section" id="schedule-pending" aria-label="Pending dates">
          <SectionHeading
            title="Pending dates"
            description="Keep a reminder here until you know the day."
            actions={
              <a href="/schedule/new?pending=1" className="diary-button diary-button-secondary">
                <Plus size={14} />
                Add reminder
              </a>
            }
          />
          <div className="schedule-list">{pendingEntries.map((entry) => card(entry))}</div>
        </section>
      )}
      {(!search || activeRecurringEntries.length > 0) && (
        <section className="schedule-section" id="schedule-recurring" aria-label="Recurring schedule">
          <SectionHeading title="Recurring commitments" />
          <div className="recurring-schedule-grid">{activeRecurringEntries.map((entry) => card(entry))}</div>
          {!activeRecurringEntries.length && (
            <p className="knowledge-card empty-state">No active weekly commitments.</p>
          )}
        </section>
      )}
      {pastGroups.length > 0 && (
        <section className="schedule-section" aria-label="Past commitments">
          <SectionHeading title="Past commitments" />
          {pastGroups.map(({ kind, title, entries, listClass }) => (
            <details key={kind} className="schedule-past" aria-label={`Past ${kind} schedule`} open={!!search}>
              <summary>
                <h3>
                  {title} <span>({entries.length})</span>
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
