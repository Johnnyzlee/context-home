import { ThreadContent } from "@/components/thread-markdown";
import { threadExcerpt } from "@/lib/thread-markdown";
import type { ScheduleCard, ScheduleItem, WeeklyEntry } from "@/lib/schedule-format";
import { PlanningText } from "@/components/planning-text";
import {
  BookOpenText,
  CalendarClock,
  CalendarRange,
  Clock3,
  ExternalLink,
  MapPin,
  Repeat2,
  UserRound,
  UserRoundCheck,
} from "lucide-react";

import {
  recurringScheduleStatusLabels,
  scheduleBadges,
  scheduleWeekdayLabels,
  type RecurringScheduleEntry,
  type ScheduleLink,
} from "@/lib/schedule-format";

type ScheduleEntryCardProps = {
  entry: ScheduleCard;
  compact?: boolean;
  headingLevel?: 3 | 4;
  completionControl?: React.ReactNode;
};

function formatDatePart(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function ScheduleLinks({ links }: { links?: readonly ScheduleLink[] }) {
  return links?.map((link, index) => (
    <a
      className="schedule-event-link"
      key={`${index}:${link.href}`}
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
    >
      <ExternalLink aria-hidden="true" />
      <PlanningText>{link.label}</PlanningText>
    </a>
  ));
}

function ScheduleTags({ entry }: { entry: ScheduleItem }) {
  const tags = scheduleBadges(entry);
  if (!tags.length) return null;
  return (
    <ul
      className={entry.kind === "recurring" ? "schedule-tags schedule-tags-inline" : "schedule-tags"}
      aria-label="Event tags"
    >
      {tags.map(({ label, tone }) => (
        <li className={tone === "ddl" ? "schedule-tag-ddl" : undefined} key={label}>
          <PlanningText>{label}</PlanningText>
        </li>
      ))}
    </ul>
  );
}

function ScheduleNote({ entry }: { entry: ScheduleCard | WeeklyEntry }) {
  if (!entry.note) return null;
  const markdown = entry.noteFormat === "markdown";
  if (!markdown && !entry.note.includes("\n") && entry.note.length <= 200) {
    return (
      <span className="schedule-note">
        <UserRoundCheck aria-hidden="true" />
        <PlanningText fallback={entry.language}>{entry.note}</PlanningText>
      </span>
    );
  }
  const body = markdown ? (
    <ThreadContent body={entry.note} format="markdown" />
  ) : (
    <div className="schedule-plain">
      <PlanningText fallback={entry.language}>{entry.note}</PlanningText>
    </div>
  );
  if (entry.note.length > 350 || entry.note.split("\n").length > 6) {
    return (
      <details className="schedule-rich schedule-fold">
        <summary>
          <span>{threadExcerpt(entry.note, entry.noteFormat, 150)}</span>
          <b>Show more</b>
          <b>Show less</b>
        </summary>
        {body}
      </details>
    );
  }
  return <div className="schedule-rich">{body}</div>;
}

export function ScheduleEntryCard({
  entry,
  compact = false,
  headingLevel = 3,
  completionControl,
}: ScheduleEntryCardProps) {
  const Heading = headingLevel === 4 ? "h4" : "h3";
  const date = "date" in entry ? entry.date : entry.month && entry.month + "-01";
  const month = date && formatDatePart(date, { month: "short" }).toUpperCase();
  const isMonthOnly = !("date" in entry) || entry.datePrecision === "month";
  const dateNumber = date && formatDatePart(date, isMonthOnly ? { year: "numeric" } : { day: "2-digit" });
  const fullDate = !("date" in entry)
    ? entry.estimate || "Date pending"
    : isMonthOnly
      ? formatDatePart(entry.date, { month: "long", year: "numeric" })
      : entry.endsOn
        ? formatDateRange(entry.date, entry.endsOn)
        : formatDatePart(entry.date, {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
          });

  return (
    <article
      className={`knowledge-card schedule-entry${compact ? " schedule-entry-compact" : ""}`}
      id={`schedule-one-off-${entry.id}`}
      tabIndex={completionControl ? -1 : undefined}
    >
      {date ? (
        <time
          className="schedule-date"
          dateTime={isMonthOnly ? date.slice(0, 7) : date}
          aria-label={fullDate}
        >
          <span>{month}</span>
          <strong className={isMonthOnly ? "schedule-date-year" : undefined}>{dateNumber}</strong>
        </time>
      ) : (
        <span className="schedule-date" aria-hidden="true">
          <CalendarClock />
        </span>
      )}
      <div className="schedule-entry-content">
        <div className="schedule-entry-heading">
          <div>
            <p className="schedule-full-date">
              <PlanningText>{fullDate}</PlanningText>
              {entry.time ? (
                <>
                  {" · "}
                  <span>
                    <PlanningText fallback={entry.language}>{entry.time}</PlanningText>
                  </span>
                </>
              ) : null}
            </p>
            <Heading>
              <PlanningText fallback={entry.language}>{entry.title}</PlanningText>
            </Heading>
          </div>
          <ScheduleTags entry={entry} />
        </div>
        <div className="schedule-entry-lower">
          <div className="schedule-details">
            {entry.location ? (
              <span>
                <MapPin aria-hidden="true" />
                <PlanningText fallback={entry.language}>{entry.location}</PlanningText>
              </span>
            ) : null}
            <ScheduleNote entry={entry} />
            <ScheduleLinks links={entry.links} />
          </div>
          {completionControl}
        </div>
      </div>
    </article>
  );
}

function formatRecurringDays(entry: RecurringScheduleEntry) {
  const labels = entry.weekdays.map((weekday) => scheduleWeekdayLabels[weekday]);

  if (labels.length === 1) {
    return `Every ${labels[0]}`;
  }

  return `Every ${labels.slice(0, -1).join(", ")} & ${labels.at(-1)}`;
}

function formatDateRange(start: string, end: string) {
  const startDate = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T00:00:00Z`);
  const startYear = startDate.getUTCFullYear();
  const endYear = endDate.getUTCFullYear();
  const startLabel = formatDatePart(start, {
    month: "short",
    day: "numeric",
    year: startYear === endYear ? undefined : "numeric",
  });
  const endLabel = formatDatePart(end, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return `${startLabel} – ${endLabel}`;
}

type RecurringScheduleEntryCardProps = {
  entry: WeeklyEntry;
  headingLevel?: 3 | 4;
  completionControl?: React.ReactNode;
};

export function RecurringScheduleEntryCard({
  entry,
  headingLevel = 3,
  completionControl,
}: RecurringScheduleEntryCardProps) {
  const Heading = headingLevel === 4 ? "h4" : "h3";
  return (
    <article
      className="knowledge-card recurring-schedule-entry"
      id={`schedule-recurring-${entry.id}`}
      tabIndex={completionControl ? -1 : undefined}
    >
      <span className="recurring-schedule-icon" aria-hidden="true">
        <Repeat2 />
      </span>
      <div className="recurring-schedule-content">
        <div className="recurring-schedule-heading">
          <div>
            <p className="recurring-pattern">
              <CalendarRange aria-hidden="true" />
              {formatRecurringDays(entry)}
            </p>
            <Heading>
              <PlanningText fallback={entry.language}>{entry.title}</PlanningText>
            </Heading>
          </div>
          <span className={`schedule-status schedule-status-${entry.status}`}>
            {recurringScheduleStatusLabels[entry.status]}
          </span>
        </div>

        <div className="schedule-details">
          <span>
            <Clock3 aria-hidden="true" />
            <PlanningText fallback={entry.language}>{entry.time}</PlanningText>
          </span>
          {entry.location ? (
            <span>
              <MapPin aria-hidden="true" />
              <PlanningText fallback={entry.language}>{entry.location}</PlanningText>
            </span>
          ) : null}
          {entry.instructor ? (
            <span>
              <UserRound aria-hidden="true" />
              <PlanningText fallback={entry.language}>{entry.instructor}</PlanningText>
            </span>
          ) : null}
          {entry.section ? (
            <span>
              <BookOpenText aria-hidden="true" />
              <PlanningText fallback={entry.language}>{entry.section}</PlanningText>
            </span>
          ) : null}
          {entry.startsOn && entry.endsOn ? (
            <span>
              <CalendarRange aria-hidden="true" />
              {formatDateRange(entry.startsOn, entry.endsOn)}
            </span>
          ) : entry.startsOn || entry.endsOn ? (
            <span lang="en">
              <CalendarRange aria-hidden="true" />
              {entry.startsOn ? "From " : "Through "}
              {formatDatePart(entry.startsOn ?? entry.endsOn!, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          ) : null}
          <ScheduleNote entry={entry} />
          <ScheduleLinks links={entry.links} />
        </div>

        <div className="recurring-schedule-footer">
          <ScheduleTags entry={entry} />
          {completionControl}
        </div>
      </div>
    </article>
  );
}
