import { useTranslations } from "@/lib/i18n/server";
import { PlanningText } from "@/components/planning-text";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  ExternalLink,
  MapPin,
  Radar,
  Repeat2,
} from "lucide-react";

import type { WeeklyOverviewDay, WeeklyOverviewItem } from "@/lib/weekly-overview";

function formatDate(locale: string, date: string, options: Intl.DateTimeFormatOptions) {
  if (options.day === "2-digit" && !options.month) return date.slice(-2);
  return new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function ItemIcon({ kind }: { kind: WeeklyOverviewItem["kind"] }) {
  if (kind === "radar") {
    return <Radar />;
  }

  if (kind === "career") {
    return <BriefcaseBusiness />;
  }

  if (kind === "recurring") {
    return <Repeat2 />;
  }

  return <CalendarDays />;
}

function WeeklyOverviewEntry({ item }: { item: WeeklyOverviewItem }) {
  const tr = useTranslations();
  return (
    <article className="knowledge-card weekly-overview-entry">
      <span className={`weekly-overview-icon weekly-overview-icon-${item.kind}`} aria-hidden="true">
        <ItemIcon kind={item.kind} />
      </span>
      <div className="weekly-overview-entry-content">
        <div className="weekly-overview-entry-heading">
          <div>
            {item.month ? (
              <p className="weekly-overview-time">
                <time dateTime={item.month}>
                  {formatDate(tr.locale, item.month + "-01", { month: "long", year: "numeric" })}
                </time>
                {" " + tr("· Day not set")}
              </p>
            ) : null}
            {item.time ? (
              <p className="weekly-overview-time">
                <Clock3 aria-hidden="true" />
                <PlanningText fallback={item.language}>{item.time}</PlanningText>
              </p>
            ) : (
              !item.month && <p className="weekly-overview-time">{tr("Time not specified")}</p>
            )}
            <h3>
              <PlanningText fallback={item.language}>{item.title}</PlanningText>
            </h3>
          </div>
          <ul className="weekly-overview-badges" aria-label={tr("Item labels")}>
            {item.badges.map((badge) => (
              <li
                className={badge.tone ? `weekly-overview-badge-${badge.tone}` : undefined}
                key={badge.label}
              >
                <PlanningText>
                  {item.kind === "career" ||
                  badge.tone ||
                  (item.kind === "recurring" && badge.label === "Recurring")
                    ? tr(badge.label)
                    : badge.label}
                </PlanningText>
              </li>
            ))}
          </ul>
        </div>

        {item.location || item.note ? (
          <div className="weekly-overview-details">
            {item.location ? (
              <span>
                <MapPin aria-hidden="true" />
                <PlanningText fallback={item.language}>{item.location}</PlanningText>
              </span>
            ) : null}
            {item.note ? (
              <p>
                <PlanningText fallback={item.language}>{item.note}</PlanningText>
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="weekly-overview-links">
          <a href={item.detailsHref}>
            {tr(item.detailsLabel)}
            <ArrowUpRight aria-hidden="true" />
          </a>
          {item.externalHref && item.externalLabel ? (
            <a href={item.externalHref} target="_blank" rel="noreferrer">
              <PlanningText fallback={item.language}>{item.externalLabel}</PlanningText>
              <ExternalLink aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function WeeklyOverviewAgenda({
  days,
  monthly,
  startsOn,
}: {
  days: readonly WeeklyOverviewDay[];
  monthly: readonly WeeklyOverviewItem[];
  startsOn: string;
}) {
  const tr = useTranslations();
  const scheduledDays = days.filter((day) => day.items.length > 0);

  return (
    <div className="weekly-overview">
      <ol className="knowledge-card weekly-overview-strip" aria-label={tr("14-day calendar")}>
        {days.map((day) => {
          const fullDate = formatDate(tr.locale, day.date, {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
          });
          const isToday = day.date === startsOn;
          const dateContent = (
            <>
              <time dateTime={day.date} aria-label={fullDate}>
                <span>{formatDate(tr.locale, day.date, { weekday: "short" })}</span>
                <strong>{formatDate(tr.locale, day.date, { day: "2-digit" })}</strong>
              </time>
              {isToday ? (
                <span className="weekly-overview-today">{tr("Today")}</span>
              ) : day.items.length > 0 ? (
                <span className="weekly-overview-day-count" aria-label={day.items.length + " " + tr("items")}>
                  {day.items.length}
                </span>
              ) : (
                <span className="weekly-overview-free" aria-label={tr("No agenda items")} />
              )}
            </>
          );

          return (
            <li
              className={`weekly-overview-strip-day${isToday ? " weekly-overview-strip-day-today" : ""}`}
              key={day.date}
            >
              {day.items.length > 0 ? (
                <a
                  className="weekly-overview-strip-target weekly-overview-strip-link"
                  href={`#weekly-overview-${day.date}`}
                  aria-label={
                    tr.zh
                      ? `跳到${fullDate}的 ${day.items.length} 项安排`
                      : `Jump to ${day.items.length} ${day.items.length === 1 ? tr("item") : tr("items")} for ${fullDate}`
                  }
                >
                  {dateContent}
                </a>
              ) : (
                <div className="weekly-overview-strip-target">{dateContent}</div>
              )}
            </li>
          );
        })}
      </ol>

      <section className="weekly-overview-agenda" aria-label={tr("Agenda for the next 14 days")}>
        {monthly.length > 0 && (
          <section className="weekly-overview-group" aria-labelledby="monthly-reminders">
            <header className="weekly-overview-group-heading">
              <h2 id="monthly-reminders">{tr("Pending dates")}</h2>
            </header>
            <div className="weekly-overview-group-items">
              {monthly.map((item) => (
                <WeeklyOverviewEntry item={item} key={item.id} />
              ))}
            </div>
          </section>
        )}
        {scheduledDays.length > 0
          ? scheduledDays.map((day) => {
              const fullDate = formatDate(tr.locale, day.date, {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              });
              const isToday = day.date === startsOn;

              return (
                <section
                  className="weekly-overview-group"
                  aria-labelledby={`weekly-overview-${day.date}`}
                  key={day.date}
                >
                  <header className="weekly-overview-group-heading">
                    <div>
                      <h2 id={`weekly-overview-${day.date}`}>{fullDate}</h2>
                      {isToday ? <span>{tr("Today")}</span> : null}
                    </div>
                    <span>
                      {day.items.length} {day.items.length === 1 ? tr("item") : tr("items")}
                    </span>
                  </header>
                  <div className="weekly-overview-group-items">
                    {day.items.map((item) => (
                      <WeeklyOverviewEntry item={item} key={item.id} />
                    ))}
                  </div>
                </section>
              );
            })
          : !monthly.length && (
              <div className="knowledge-card weekly-overview-empty">
                <CalendarDays aria-hidden="true" />
                <div>
                  <h2>{tr("No agenda items")}</h2>
                  <p>{tr("No items are listed for the next 14 days.")}</p>
                </div>
              </div>
            )}
      </section>
    </div>
  );
}
