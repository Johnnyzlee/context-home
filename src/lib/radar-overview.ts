import "server-only";
import { Temporal } from "@js-temporal/polyfill";
import { HONG_KONG_TIME_ZONE } from "@/lib/calendar";
import type { RadarItem } from "@/lib/radar";
import type { RadarDate } from "@/lib/radar-dates";
import { validScheduleUrl } from "@/lib/schedule-format";
import { threadExcerpt } from "@/lib/thread-markdown";
import type { SortableWeeklyOverviewItem } from "@/lib/weekly-overview";

function hongKong(ms: number) {
  const local = Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(HONG_KONG_TIME_ZONE);
  return {
    date: local.toPlainDate().toString(),
    time: local.toPlainTime().toString({ smallestUnit: "minute" }),
  };
}

function milestoneTime(d: RadarDate, start: ReturnType<typeof hongKong>, carried: boolean) {
  const deadline = d.start === d.until;
  const range = !!d.endDate || (!!d.time && !!d.endTime);
  const foreign = d.zone !== HONG_KONG_TIME_ZONE;
  const parts: string[] = [];
  if (d.label) parts.push(d.label);
  if (deadline) {
    parts.push("By " + start.time + " HKT");
  } else if (range) {
    const from = carried ? "Ongoing" : d.time || foreign ? start.time + " HKT" : "";
    if (d.endTime || foreign) {
      const to = hongKong(d.until);
      const endLabel = (carried || to.date !== start.date ? to.date + " " : "") + to.time + " HKT";
      parts.push(from ? from + " – " + endLabel : "Ends " + endLabel);
    } else {
      if (from) parts.push(from);
      parts.push("Through " + d.endDate);
    }
  } else if (d.time) {
    parts.push((carried ? "Started " + start.date + " " : "") + start.time + " HKT");
  } else if (!foreign) {
    parts.push("All day");
  }
  if (foreign) {
    const localStart = d.date + (d.time ? " " + d.time : "");
    const localEnd =
      (d.endDate && d.endDate !== d.date ? " – " + d.endDate : "") +
      (d.endTime ? (d.time && !d.endDate ? "–" : " ") + d.endTime : "");
    parts.push(localStart + localEnd + " " + d.zone);
  }
  return parts.join(" · ");
}

// Parse the Markdown excerpt once, even if several milestones are visible.
export function radarOverviewItems(
  item: RadarItem,
  dates: RadarDate[],
  startsOn: string,
): SortableWeeklyOverviewItem[] {
  const labels = new Map([["radar", "Radar"]]);
  for (const label of [item.category, ...item.tags]) {
    const key = label.toLowerCase();
    if (key && !labels.has(key)) labels.set(key, label);
  }
  const link = item.links[0];
  const href = link && validScheduleUrl(link.href) ? link.href : undefined;
  const note = item.notes && threadExcerpt(item.notes, "markdown", 200);
  const badges = [...labels.values()].map((label) =>
    label === "Radar" ? { label, tone: "radar" as const } : { label },
  );
  return dates.map((milestone) => {
    const start = hongKong(milestone.start);
    const carried = start.date < startsOn;
    return {
      id: "radar:" + item.id + ":" + milestone.id,
      kind: "radar",
      date: carried ? startsOn : start.date,
      sortTime: carried ? "00:00" : start.time,
      time: milestoneTime(milestone, start, carried),
      title: item.title,
      location: item.location,
      note,
      badges,
      detailsHref: "/radar?item=" + item.id + "#radar-" + item.id,
      detailsLabel: "Open Radar",
      externalHref: href,
      externalLabel: href ? link.label || new URL(href).hostname : undefined,
    };
  });
}
