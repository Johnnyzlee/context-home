import "server-only";

import {
  careerActivityLabels,
  careerActivities,
  careerActivityStatusLabels,
} from "@/content/career";
import {
  scheduleBadges,
  type RecurringScheduleEntry,
  type ScheduleWeekday,
} from "@/lib/schedule-format";
import { getOneOffScheduleEntryEndDate } from "@/lib/schedule-calendar";
import { threadExcerpt } from "@/lib/thread-markdown";
import { requireSession } from "@/lib/auth-server";
import { Temporal } from "@js-temporal/polyfill";
import { radarMilestones } from "@/lib/radar";
import { RadarError } from "@/lib/radar-format";
import { radarOverviewItems } from "@/lib/radar-overview";
import { dateKeyInHongKong, HONG_KONG_TIME_ZONE } from "@/lib/calendar";
import { getScheduleView } from "@/lib/schedule-completion";

export type WeeklyOverviewBadge = {
  label: string;
  tone?: "career" | "ddl" | "radar";
};

export type WeeklyOverviewItem = {
  id: string;
  kind: "career" | "one-off" | "recurring" | "radar";
  title: string;
  month?: string;
  time?: string;
  location?: string;
  note?: string;
  language?: "zh-CN";
  badges: readonly WeeklyOverviewBadge[];
  detailsHref: string;
  detailsLabel: "Open Career" | "Open Schedule" | "Open Radar";
  externalHref?: string;
  externalLabel?: string;
};

export type WeeklyOverviewDay = {
  date: string;
  items: readonly WeeklyOverviewItem[];
};

export type WeeklyOverview = {
  startsOn: string;
  endsOn: string;
  days: readonly WeeklyOverviewDay[];
  monthly: readonly WeeklyOverviewItem[];
  completionStorageAvailable: boolean;
  storageAvailable: boolean;
  radarStorageAvailable: boolean;
  itemCount: number;
};

export type SortableWeeklyOverviewItem = WeeklyOverviewItem & {
  date: string;
  sortTime: string;
};

const weekdaysByUtcDay: readonly ScheduleWeekday[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function firstDateInWindow(date: string, startsOn: string) {
  return date < startsOn ? startsOn : date;
}

function firstTime(time?: string) {
  const match = time?.match(/(?:^|\D)([01]\d|2[0-3]):([0-5]\d)/);
  return match ? `${match[1]}:${match[2]}` : "00:00";
}

function occursOn(entry: RecurringScheduleEntry, date: string) {
  if (entry.status !== "confirmed") {
    return false;
  }

  if (entry.startsOn && date < entry.startsOn) {
    return false;
  }

  if (entry.endsOn && date > entry.endsOn) {
    return false;
  }

  const weekday = weekdaysByUtcDay[new Date(`${date}T00:00:00Z`).getUTCDay()];
  return entry.weekdays.includes(weekday);
}

function sortItems(left: SortableWeeklyOverviewItem, right: SortableWeeklyOverviewItem) {
  return left.date.localeCompare(right.date)
    || left.sortTime.localeCompare(right.sortTime)
    || left.title.localeCompare(right.title)
    || left.id.localeCompare(right.id);
}

function toOverviewItem(item: SortableWeeklyOverviewItem): WeeklyOverviewItem {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    month: item.month,
    time: item.time,
    location: item.location,
    note: item.note,
    language: item.language,
    badges: item.badges,
    detailsHref: item.detailsHref,
    detailsLabel: item.detailsLabel,
    externalHref: item.externalHref,
    externalLabel: item.externalLabel,
  };
}

export async function getWeeklyOverview(
  referenceDate = new Date(),
): Promise<WeeklyOverview> {
  await requireSession("owner");

  const startsOn = dateKeyInHongKong(referenceDate);
  const days = Array.from({ length: 14 }, (_, index) => addDays(startsOn, index));
  const endsOn = days.at(-1) ?? startsOn;
  const before = Temporal.PlainDate.from(endsOn).add({ days: 1 })
    .toZonedDateTime(HONG_KONG_TIME_ZONE).epochMilliseconds;
  const [scheduleView, milestones] = await Promise.all([
    getScheduleView(referenceDate),
    radarMilestones(referenceDate.getTime(), before).catch((error: unknown) => {
      if (error instanceof RadarError && error.code === "unavailable") return null;
      throw error;
    }),
  ]);
  const items = (milestones ?? []).flatMap(({ item, dates }) =>
    radarOverviewItems(item, dates, startsOn),
  );

  for (const entry of [...scheduleView.upcomingEntries, ...scheduleView.pendingEntries]) {
    if ("date" in entry) {
      if (entry.date > endsOn || getOneOffScheduleEntryEndDate(entry) < startsOn) continue;
    } else if (!entry.month || entry.month > endsOn.slice(0, 7) || entry.month < startsOn.slice(0, 7)) {
      continue;
    }

    items.push({
      id: `one-off:${entry.id}`,
      kind: "one-off",
      date: "date" in entry ? firstDateInWindow(entry.date, startsOn) : entry.month!,
      sortTime: firstTime(entry.time),
      title: entry.title,
      month: "date" in entry ? undefined : entry.month,
      time: entry.time,
      location: entry.location,
      note: entry.note && entry.noteFormat === "markdown" ? threadExcerpt(entry.note, "markdown", 200) : entry.note,
      language: entry.language,
      badges: scheduleBadges(entry),
      detailsHref: `/schedule#schedule-one-off-${entry.id}`,
      detailsLabel: "Open Schedule",
      externalHref: entry.links?.[0]?.href,
      externalLabel: entry.links?.[0]?.label,
    });
  }

  for (const entry of scheduleView.activeRecurringEntries) {
    for (const date of days) {
      if (!occursOn(entry, date)) {
        continue;
      }

      items.push({
        id: `recurring:${entry.id}:${date}`,
        kind: "recurring",
        date,
        sortTime: firstTime(entry.time),
        title: entry.title,
        time: entry.time,
        location: entry.location,
        note: entry.note && entry.noteFormat === "markdown" ? threadExcerpt(entry.note, "markdown", 200) : entry.note,
        language: entry.language,
        badges: [
          { label: "Recurring" },
          ...scheduleBadges(entry).filter(({ label }) => label.toLowerCase() !== "recurring"),
        ],
        detailsHref: `/schedule#schedule-recurring-${entry.id}`,
        detailsLabel: "Open Schedule",
      });
    }
  }

  for (const activity of careerActivities) {
    const activityEndsOn = activity.endsOn ?? activity.date;

    if (activity.date > endsOn || activityEndsOn < startsOn) {
      continue;
    }

    items.push({
      id: `career:${activity.id}`,
      kind: "career",
      date: firstDateInWindow(activity.date, startsOn),
      sortTime: firstTime(activity.time),
      title: activity.title,
      time: activity.time,
      location: activity.location,
      note: activity.note,
      language: activity.language,
      badges: [
        { label: careerActivityLabels[activity.kind], tone: "career" },
        ...(activity.status
          ? [{ label: careerActivityStatusLabels[activity.status] }]
          : []),
      ],
      detailsHref: `/career#career-activity-${activity.id}`,
      detailsLabel: "Open Career",
    });
  }

  items.sort(sortItems);

  return {
    startsOn,
    endsOn,
    completionStorageAvailable: scheduleView.completionStorageAvailable,
    storageAvailable: scheduleView.storageAvailable,
    radarStorageAvailable: milestones !== null,
    monthly: items.filter(item => item.month).map(toOverviewItem),
    itemCount: items.length,
    days: days.map((date) => ({
      date,
      items: items
        .filter((item) => !item.month && item.date === date)
        .map(toOverviewItem),
    })),
  };
}
