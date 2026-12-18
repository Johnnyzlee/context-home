import { isIsoCalendarDate } from "@/lib/diary-format";

export const threadStatusLabels = {
  active: "Active",
  waiting: "Waiting",
  "on-hold": "On hold",
  closed: "Closed",
} as const;
export type ThreadStatus = keyof typeof threadStatusLabels;
// Keep the existing storage key so saved records and open forms stay compatible.
export const threadKindLabels = { update: "Update", reflection: "Reflection", email: "Record" } as const;
export type ThreadKind = keyof typeof threadKindLabels;
export const THREAD_PAGE_SIZE = 20;
export const THREAD_EVENT_PAGE_SIZE = 20;

export const threadOrderLabels = {
  "date-desc": "Event date: newest first",
  "date-asc": "Event date: oldest first",
  "edited-desc": "Edited: newest first",
  "edited-asc": "Edited: oldest first",
} as const;
export type ThreadOrder = keyof typeof threadOrderLabels;
export function threadOrder(value?: string): ThreadOrder {
  if (value === "oldest") return "date-asc";
  return value && Object.hasOwn(threadOrderLabels, value) ? (value as ThreadOrder) : "date-desc";
}

export function isThreadStatus(value: string): value is ThreadStatus {
  return Object.hasOwn(threadStatusLabels, value);
}
export function isThreadKind(value: string): value is ThreadKind {
  return Object.hasOwn(threadKindLabels, value);
}
export function isThreadId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
export function threadDate(value: string) {
  return isIsoCalendarDate(value) && value >= "1900-01-01" && value <= "2100-12-31";
}
export function threadTimestamp(value: string, locale = "en-GB") {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Hong_Kong",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
export function positivePage(value: string | undefined) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 1_000_000) : 1;
}

// Carry only recognized local filter parameters through detail-page navigation.
export function threadIndexLocation(value: string) {
  if (!value.startsWith("/threads?") || value.length > 16_000) return "/threads";
  const source = new URLSearchParams(value.slice(9));
  const query = new URLSearchParams();
  if (source.get("filter") === "1") {
    query.set("filter", "1");
    for (const tag of [...new Set(source.getAll("tag"))].filter(isThreadId).slice(0, 200))
      query.append("tag", tag);
    if (source.get("untagged") === "1") query.set("untagged", "1");
  }
  const state = source.get("state");
  if (state && isThreadStatus(state)) query.set("state", state);
  const page = positivePage(source.get("page") ?? undefined);
  if (page > 1) query.set("page", String(page));
  return query.size ? `/threads?${query}` : "/threads";
}
