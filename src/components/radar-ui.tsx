import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { Temporal } from "@js-temporal/polyfill";
import { Archive, ArrowUpRight, Bookmark, ChevronDown, MapPin, Pencil } from "lucide-react";
import { PlanningText } from "@/components/planning-text";
import { RadarForm } from "@/components/radar-controls";
import { ThreadContent } from "@/components/thread-markdown";
import { HONG_KONG_TIME_ZONE } from "@/lib/calendar";
import type { RadarEntry } from "@/lib/radar";
import type { RadarDate } from "@/lib/radar-dates";
import { radarPath, radarQuery, type RadarView } from "@/lib/radar-format";
import { validScheduleUrl } from "@/lib/schedule-format";
import { threadExcerpt } from "@/lib/thread-markdown";

export function RadarUnavailable() {
  const tr = useTranslations();
  return (
    <section className="knowledge-card wallet-empty">
      <h1>{tr("Radar unavailable")}</h1>
      <p>{tr("Storage could not be reached. Please try again later.")}</p>
    </section>
  );
}

function DateLine({ date: d }: { date: RadarDate }) {
  const tr = useTranslations();
  const fullDate = new Intl.DateTimeFormat(tr.locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const sameDay = !d.endDate || d.endDate === d.date;
  const zone = d.zone === HONG_KONG_TIME_ZONE ? (d.time || d.endTime ? tr("HKT") : "") : d.zone;
  const endSeparator = sameDay && d.time ? "–" : !d.time && !d.endDate ? " " + tr("· by") + " " : " · ";
  return (
    <span>
      {d.label && (
        <>
          <PlanningText>{d.label}</PlanningText> ·{" "}
        </>
      )}
      <time dateTime={d.date}>{fullDate.format(Date.parse(d.date))}</time>
      {d.time && " · " + d.time}
      {!sameDay && (
        <>
          {" "}
          – <time dateTime={d.endDate}>{fullDate.format(Date.parse(d.endDate))}</time>
        </>
      )}
      {d.endTime && endSeparator + d.endTime}
      {zone && (zone.length <= 3 ? "\u00a0" : " ") + zone}
    </span>
  );
}

function Marker({ item, now }: { item: RadarEntry; now: number }) {
  const tr = useTranslations();
  const month = new Intl.DateTimeFormat(tr.locale, { month: "short", timeZone: "UTC" });
  const d = item.primary;
  if (!d) return item.archived !== null ? <Archive size={18} /> : <Bookmark size={18} />;
  const ongoing = d.start <= now && d.until > now && (d.endDate || d.endTime);
  const day = ongoing || item.expired ? d.endDate || d.date : d.date;
  const today = Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(d.zone === "AoE" ? "-12:00" : d.zone)
    .toPlainDate();
  const distance = today.until(day).days;
  const relative =
    distance === 0
      ? tr("Today")
      : distance === 1
        ? tr("Tomorrow")
        : distance > 1
          ? tr.zh
            ? distance + " 天后"
            : tr("In") + " " + distance + " " + tr("days")
          : "";
  return (
    <>
      <span>{month.format(Date.parse(day))}</span>
      <strong>{day.slice(-2)}</strong>
      {!item.expired && <small>{ongoing ? tr("Ends") + " " + relative.toLowerCase() : relative}</small>}
    </>
  );
}

function ItemActions({ item, view }: { item: RadarEntry; view: RadarView }) {
  const archive = item.archived !== null ? "restore" : "archive";
  const actions = item.expired ? ["delete" as const] : ([archive, "delete"] as const);
  return (
    <div className="wallet-actions">
      {actions.map((mode) => (
        <RadarForm mode={mode} key={mode}>
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="revision" value={item.revision} />
          <input type="hidden" name="operation" value={mode} />
          <input type="hidden" name="filters" value={radarQuery(view).toString()} />
        </RadarForm>
      ))}
    </div>
  );
}

export function RadarCard({
  item,
  view,
  now,
  expanded,
}: {
  item: RadarEntry;
  view: RadarView;
  now: number;
  expanded?: boolean;
}) {
  const tr = useTranslations();
  const { id, primary, next, dates, category, tags, notes, location, links } = item;
  const cutoff = dates.find((d) => d.id === item.expiration);
  return (
    <article className="radar-card" id={"radar-" + id} aria-labelledby={"title-" + id}>
      <div className="radar-marker" aria-hidden="true">
        <Marker item={item} now={now} />
      </div>
      <div className="radar-body">
        <header>
          <h3 id={"title-" + id}>
            <PlanningText>{item.title}</PlanningText>
          </h3>
          {category && (
            <span className="radar-category">
              <PlanningText>{category}</PlanningText>
            </span>
          )}
          {item.group === "archive" && (
            <span className="radar-status">{item.expired ? tr("Expired") : tr("Archived")}</span>
          )}
          <a
            className="radar-edit"
            href={radarPath(view, "/radar/" + id + "/edit")}
            aria-label={tr("Edit") + " " + item.title}
          >
            <Pencil size={13} aria-hidden="true" /> {tr("Edit")}
          </a>
        </header>
        {primary && (
          <div className="radar-when">
            <DateLine date={primary} />
          </div>
        )}
        {next && item.group === "current" && next !== cutoff && (
          <div className="radar-next">
            {tr("Next ·")} <DateLine date={next} />
          </div>
        )}
        {cutoff && item.group !== "archive" && (
          <div className="radar-next">
            {cutoff === primary ? (
              tr("Expires after this date")
            ) : (
              <>
                {tr("Expires after ·")} <DateLine date={cutoff} />
              </>
            )}
          </div>
        )}
        {(location || tags.length > 0) && (
          <div className="radar-meta">
            {location && (
              <span>
                <MapPin size={13} aria-hidden="true" />
                <PlanningText>{location}</PlanningText>
              </span>
            )}
            {tags.map((tag) => (
              <span key={tag}>
                #<PlanningText>{tag}</PlanningText>
              </span>
            ))}
          </div>
        )}
        {notes && (
          <p className="radar-excerpt">
            <PlanningText>{threadExcerpt(notes, "markdown", 130)}</PlanningText>
          </p>
        )}
        {links.length > 0 && (
          <div className="radar-links">
            {links.map(
              ({ label, href }, index) =>
                validScheduleUrl(href) && (
                  <a key={index} href={href} target="_blank" rel="noopener noreferrer">
                    <PlanningText>{label || new URL(href).hostname}</PlanningText>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                ),
            )}
          </div>
        )}
        <details className="radar-details" open={expanded}>
          <summary>
            <ChevronDown size={15} aria-hidden="true" />
            {dates.length > 1 ? dates.length + " " + tr("dates & details") : tr("Details")}
            <span className="sr-only">
              {" "}
              {tr("for")} {item.title}
            </span>
          </summary>
          <div className="radar-expanded">
            {dates.length > 0 && (
              <>
                <ol className="radar-timeline" aria-label={tr("All dates")}>
                  {dates.map((d) => (
                    <li key={d.id} data-past={d.until <= now} data-primary={d.id === primary?.id}>
                      <DateLine date={d} />
                      {d.id === item.expiration && <strong>{tr("Expires here")}</strong>}
                    </li>
                  ))}
                </ol>
                {item.expiration === "never" && <p>{tr("Never expires")}</p>}
              </>
            )}
            {notes && <ThreadContent body={notes} format="markdown" />}
            {item.expired && (
              <p>{tr("Edit the dates or choose Never expire to return this item to your active list.")}</p>
            )}
            {item.archived !== null && <p>{tr("Restoring this item applies its expiration rule again.")}</p>}
            <ItemActions item={item} view={view} />
          </div>
        </details>
      </div>
    </article>
  );
}
