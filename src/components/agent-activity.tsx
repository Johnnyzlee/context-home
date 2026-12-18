import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { DateStamp, Pager } from "@/components/agent-ui";
import { HONG_KONG_TIME_ZONE } from "@/lib/calendar";
import type { getAgent } from "@/lib/agents/owner";
import { pageSize } from "@/lib/agents/schedules";

type Details = Awaited<ReturnType<typeof getAgent>>;
type Row = Details["activity"][number];
type EntryProps = { row: Row; links: Details["links"] };

const timeRange = (zh: boolean) =>
  new Intl.DateTimeFormat(zh ? "zh-CN" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: HONG_KONG_TIME_ZONE,
  });

// Keep Owner decisions separate, even if they occur between two calls.
function groupsForPage(rows: Row[]) {
  const groups: Row[][] = [];
  let requests: Row[] = [];
  for (const row of rows) {
    if (row.actor === "owner") {
      groups.push([row]);
      continue;
    }
    if (requests[0]?.group_start.getTime() !== row.group_start.getTime()) {
      requests = [];
      groups.push(requests);
    }
    requests.push(row);
  }
  return groups;
}

function References({ row, links }: EntryProps) {
  const tr = useTranslations();
  if (!row.read_refs?.length) return null;
  const schedules = row.action === "Read schedules";
  return (
    <details className="activity-refs">
      <summary>{schedules ? tr("Records returned") : tr("Record IDs returned")}</summary>
      {schedules && <p>{tr("Current titles are shown. A recurring entry can appear more than once.")}</p>}
      {row.read_refs.map((ref, index) => {
        const entry = schedules ? links.get(ref) : null;
        return (
          <p key={index}>
            {entry ? (
              <a className="agent-back" href={"/schedule#schedule-" + entry.kind + "-" + entry.id}>
                {entry.title}
              </a>
            ) : schedules ? (
              tr("Entry no longer available")
            ) : (
              ref
            )}
          </p>
        );
      })}
    </details>
  );
}

function countText(count: number) {
  return count === 1 ? "1 record" : count + " records";
}

function EventRow({ row, links }: EntryProps) {
  const tr = useTranslations();
  const http = row.http_status !== null;
  return (
    <article className="agent-entry activity-event">
      <div className="agent-split">
        <h3>
          {row.actor === "owner" ? tr("Owner") : tr("Agent")} · {tr(row.action)}
        </h3>
        <div className="activity-outcome" data-failed={(row.http_status ?? 0) >= 400}>
          {http && <strong>HTTP {row.http_status}</strong>}
          <span>{row.result === "pending" && tr.zh ? "待确认" : tr(row.result.replaceAll("_", " "))}</span>
        </div>
      </div>
      <p className="activity-time">
        <DateStamp date={row.occurred_at} />
        {(http || row.item_count != null) &&
          " · " +
            (tr.zh
              ? "已返回 " + (row.item_count ?? 0) + " 条记录"
              : countText(row.item_count ?? 0) + " returned")}
      </p>
      {http ? (
        <>
          <code className="activity-url" dir="ltr">
            <b>{row.http_method}</b> {row.request_url}
          </code>
          {row.url_redacted && <p>{tr("Some URL details were omitted for privacy.")}</p>}
        </>
      ) : (
        row.actor === "agent" && <p>{tr("HTTP details were not recorded for this earlier request.")}</p>
      )}
      {!!row.fields?.length && <p>{row.fields.join(" · ")}</p>}
      <References row={row} links={links} />
      {row.request_id && (
        <p>
          {tr("Request ·")} {row.request_id}
        </p>
      )}
      {row.entry_id && (
        <a className="agent-back" href={"/schedule#schedule-one-off-" + row.entry_id}>
          {tr("View schedule")}
        </a>
      )}
    </article>
  );
}

function RequestGroup({
  rows,
  links,
  expanded,
}: {
  rows: Row[];
  links: Details["links"];
  expanded: boolean;
}) {
  const tr = useTranslations();
  const first = rows[0];
  const { group_size: total, group_successes: successes, group_failures: failures } = first;
  const unknown = total - successes - failures;
  return (
    <details className="activity-group" open={expanded}>
      <summary>
        <strong>
          {timeRange(tr.zh).formatRange(first.group_start, first.group_end)} {tr("HKT")}
        </strong>
        <span>
          {" "}
          · {total} {total === 1 ? tr("request") : tr("requests")}
        </span>
        <span className="activity-stats">
          {successes > 0 && (
            <span>
              {successes} {tr("succeeded")}
            </span>
          )}
          {failures > 0 && (
            <strong className="danger">
              {failures} {tr("failed")}
            </strong>
          )}
          {unknown > 0 && (
            <span>
              {unknown} {tr("without HTTP status")}
            </span>
          )}
          {first.group_records !== null && (
            <span>
              {tr.zh
                ? "已返回 " + first.group_records + " 条记录"
                : countText(first.group_records) + " returned"}
            </span>
          )}
        </span>
        {rows.length < total && (
          <span>
            {tr("Showing")} {first.group_position}–{rows.at(-1)?.group_position} {tr("of")} {total}{" "}
            {tr("requests on this page")}
          </span>
        )}
      </summary>
      {rows.map((row) => (
        <EventRow key={row.id} row={row} links={links} />
      ))}
    </details>
  );
}

export function Activity({ data: { activity, links }, page }: { data: Details; page: number }) {
  const tr = useTranslations();
  const groups = groupsForPage(activity.slice(0, pageSize));
  const latest = groups.find((group) => group[0].actor === "agent");
  return (
    <section className="knowledge-card agent-panel">
      <h2>{tr("Activity")}</h2>
      <p>
        {tr(
          "Requests up to 60 seconds apart are grouped by time. Totals include the whole group, even across pages.",
        )}
      </p>
      {groups.length === 0 && <p>{tr("No activity on this page.")}</p>}
      {groups.map((rows) =>
        rows[0].actor === "owner" ? (
          <EventRow key={rows[0].id} row={rows[0]} links={links} />
        ) : (
          <RequestGroup key={rows[0].id} rows={rows} links={links} expanded={rows === latest} />
        ),
      )}
      <Pager page={page} more={activity.length > pageSize} view="activity" />
    </section>
  );
}
