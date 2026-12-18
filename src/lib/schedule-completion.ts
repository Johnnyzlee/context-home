import "server-only";
import { requireSession } from "@/lib/auth-server";
import { dateKeyInHongKong } from "@/lib/calendar";
import { getOneOffScheduleEntryEndDate } from "@/lib/schedule-calendar";
import {
  scheduleBadges,
  ScheduleError,
  type ScheduleCard,
  type WeeklyEntry,
  type DatedEntry,
  type PendingEntry,
  type ScheduleItem,
} from "@/lib/schedule-format";
import { scheduleItems, completionKeys } from "@/lib/schedule";

function matches(item: ScheduleItem, terms: string[]) {
  const text = [
    item.title,
    item.location,
    item.note,
    item.time,
    item.estimate,
    ...scheduleBadges(item).map((tag) => tag.label),
    ...(item.links ?? []).map((link) => link.label),
    ...(item.kind === "recurring" ? [item.instructor, item.section] : []),
  ]
    .join(" ")
    .toLowerCase();
  return terms.every((term) => text.includes(term));
}

export function groupSchedule(
  entries: ScheduleItem[],
  manualCompletionKeys: Set<string>,
  today: string,
  search = "",
) {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const upcomingEntries: DatedEntry[] = [],
    pendingEntries: PendingEntry[] = [],
    pastEntries: ScheduleCard[] = [];
  const activeRecurringEntries: WeeklyEntry[] = [],
    pastRecurringEntries: WeeklyEntry[] = [];
  for (const item of entries) {
    if (terms.length && !matches(item, terms)) continue;
    const completed = manualCompletionKeys.has(item.kind + ":" + item.id);
    if (item.kind === "recurring") {
      const past = completed || (item.endsOn && item.endsOn < today);
      (past ? pastRecurringEntries : activeRecurringEntries).push(item);
    } else if (completed) pastEntries.push(item);
    else if (!("date" in item)) pendingEntries.push(item);
    else if (getOneOffScheduleEntryEndDate(item) < today) pastEntries.push(item);
    else upcomingEntries.push(item);
  }
  const sortKey = (entry: ScheduleCard) => ("date" in entry ? entry.date : (entry.month ?? ""));
  upcomingEntries.sort((a, b) => a.date.localeCompare(b.date));
  pendingEntries.sort((a, b) => (a.month ?? "9999-13").localeCompare(b.month ?? "9999-13"));
  pastEntries.sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
  return {
    upcomingEntries,
    pendingEntries,
    pastEntries,
    activeRecurringEntries,
    pastRecurringEntries,
    manualCompletionKeys,
  };
}

function offline(error: unknown) {
  if (error instanceof ScheduleError && error.code === "unavailable") return null;
  throw error;
}
export async function getScheduleView(referenceDate = new Date(), search = "") {
  await requireSession("owner");
  const [entries, keys] = await Promise.all([
    scheduleItems().catch(offline),
    completionKeys().catch(offline),
  ]);
  return {
    ...groupSchedule(entries ?? [], keys ?? new Set(), dateKeyInHongKong(referenceDate), search),
    storageAvailable: entries !== null,
    completionStorageAvailable: keys !== null,
  };
}
