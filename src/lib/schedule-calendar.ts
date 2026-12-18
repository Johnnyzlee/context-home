import "server-only";

import { dateKeyInHongKong } from "@/lib/calendar";

import type { DatedEntry, OneOffScheduleEntry } from "@/lib/schedule-format";

function lastDateKeyInMonth(dateKey: string) {
  const [year, month] = dateKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

export function getOneOffScheduleEntryEndDate(entry: OneOffScheduleEntry) {
  if (entry.endsOn) {
    return entry.endsOn;
  }

  if (entry.datePrecision === "month") {
    return lastDateKeyInMonth(entry.date);
  }

  return entry.date;
}

export type ScheduleMonthGroup = {
  key: string;
  label: string;
  entries: readonly DatedEntry[];
};

function monthIndex(dateKey: string) {
  const [year, month] = dateKey.split("-").map(Number);

  return year * 12 + month - 1;
}

function monthLabel(dateKey: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${dateKey.slice(0, 7)}-01T00:00:00Z`));
}

export function groupUpcomingScheduleEntries(
  upcomingEntries: readonly DatedEntry[],
  referenceDate = new Date(),
): readonly ScheduleMonthGroup[] {
  const currentDateKey = dateKeyInHongKong(referenceDate);
  const currentMonthIndex = monthIndex(currentDateKey);
  const groups = new Map<string, { key: string; label: string; entries: DatedEntry[] }>();

  for (const entry of upcomingEntries) {
    const groupingDateKey = entry.date < currentDateKey ? currentDateKey : entry.date;
    const isBeyondSixMonths = monthIndex(groupingDateKey) - currentMonthIndex >= 6;
    const key = isBeyondSixMonths ? "beyond-six-months" : groupingDateKey.slice(0, 7);
    const label = isBeyondSixMonths ? "Beyond 6 months" : monthLabel(groupingDateKey);
    const group = groups.get(key) ?? { key, label, entries: [] };

    group.entries.push(entry);
    groups.set(key, group);
  }

  return [...groups.values()];
}
