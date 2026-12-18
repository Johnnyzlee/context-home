export const scheduleTagLabels = {
  personal: "Personal",
  ddl: "DDL",
  research: "Research Activity",
  course: "Course",
} as const;

export type ScheduleTag = keyof typeof scheduleTagLabels;
export const scheduleTagLimit = 12;
export const scheduleTagLength = 30;

export function normalizeTagName(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function validTagName(name: string) {
  return name.length <= scheduleTagLength && /[^\s\p{Cf}]/u.test(name) && !/\p{Cc}/u.test(name);
}

export type ScheduleContentLanguage = "zh-CN";

export type ScheduleLink = {
  href: string;
  label: string;
};

export type OneOffScheduleEntry = {
  id: string;
  title: string;
  date: string;
  datePrecision?: "day" | "month";
  endsOn?: string;
  time?: string;
  location?: string;
  note?: string;
  links?: readonly ScheduleLink[];
  tags: readonly ScheduleTag[];
  language?: ScheduleContentLanguage;
};

export const scheduleWeekdayLabels = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
} as const;

export type ScheduleWeekday = keyof typeof scheduleWeekdayLabels;

export const recurringScheduleStatusLabels = {
  confirmed: "Confirmed",
  trial: "Trial",
} as const;

export type RecurringScheduleStatus = keyof typeof recurringScheduleStatusLabels;

export type RecurringScheduleEntry = {
  id: string;
  title: string;
  weekdays: readonly ScheduleWeekday[];
  time: string;
  startsOn?: string;
  endsOn?: string;
  location?: string;
  links?: readonly ScheduleLink[];
  instructor?: string;
  section?: string;
  note?: string;
  status: RecurringScheduleStatus;
  tags: readonly ScheduleTag[];
  language?: ScheduleContentLanguage;
};

export type ScheduleKind = "one-off" | "recurring";
export type ScheduleMeta = {
  revision: number;
  noteFormat: "plain" | "markdown";
  estimate: string;
  customTags: readonly string[];
};
export type DatedEntry = OneOffScheduleEntry & ScheduleMeta & { kind: "one-off" };
export type PendingEntry = Omit<DatedEntry, "date" | "datePrecision"> & { month?: string };
export type ScheduleCard = DatedEntry | PendingEntry;
export type WeeklyEntry = RecurringScheduleEntry & ScheduleMeta & { kind: "recurring" };
export type ScheduleItem = ScheduleCard | WeeklyEntry;

export function scheduleBadges(item: ScheduleItem): { label: string; tone?: "ddl" }[] {
  return [
    ...item.tags.map((tag) => ({
      label: scheduleTagLabels[tag],
      ...(tag === "ddl" && { tone: "ddl" as const }),
    })),
    ...item.customTags.map((label) => ({ label })),
  ];
}

export const scheduleErrors = {
  invalid: "Check the title, dates, weekdays and field lengths.",
  dates: "Enter valid dates. The end cannot be earlier than the start.",
  weekly: "Select a weekday and enter the time for this weekly schedule.",
  tags: `Choose up to ${scheduleTagLimit} tags. Each name must be 1–${scheduleTagLength} characters.`,
  links: "Each link needs a label and a valid HTTP or HTTPS address without login details.",
  conflict: "This entry changed or was deleted. Copy your changes before reloading.",
  duplicate: "A similar entry already exists. Review it or save another copy.",
  unavailable: "Could not confirm this change. Check Schedule before retrying.",
};
export class ScheduleError extends Error {
  constructor(public readonly code: keyof typeof scheduleErrors) {
    super(code);
  }
}

const monthNames = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(Date.UTC(2020, i, 1)),
);
export function estimateMonth(value: string) {
  if (/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)) return value;
  const match = /^([a-z]+)\s+([1-9]\d{3})$/i.exec(value);
  if (!match) return;
  const i = monthNames.findIndex((name) => name.toLowerCase() === match[1].toLowerCase());
  if (i >= 0) return match[2] + "-" + String(i + 1).padStart(2, "0");
}

export function entryKey(kind: unknown, id: unknown) {
  if (
    (kind !== "one-off" && kind !== "recurring") ||
    typeof id !== "string" ||
    id.length > 200 ||
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)
  )
    throw new ScheduleError("invalid");
  return { kind: kind as ScheduleKind, id };
}
export function revision(data: FormData) {
  const text = String(data.get("revision"));
  if (!/^[1-9]\d{0,9}$/.test(text) || Number(text) >= 2147483647) throw new ScheduleError("invalid");
  return Number(text);
}
function field(value: FormDataEntryValue | null, max: number) {
  if (typeof value !== "string" || value.includes("\0") || value.length > max)
    throw new ScheduleError("invalid");
  return value.trim() ? value : "";
}
function day(data: FormData, name: string) {
  const value = field(data.get(name) ?? "", 10);
  if (!value) return undefined;
  const date = new Date(value + "T00:00:00Z");
  if (
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(date.valueOf()) ||
    date.toISOString().slice(0, 10) !== value
  )
    throw new ScheduleError("dates");
  return value;
}
export function oneOffDates(data: FormData) {
  const date = day(data, "date"),
    endsOn = day(data, "endsOn");
  const estimate = field(data.get("estimate"), 1000);
  if ((endsOn && (!date || date > endsOn)) || (data.get("timing") === "pending" && date))
    throw new ScheduleError("dates");
  return { date, endsOn, estimate };
}
export function validScheduleUrl(value: string) {
  if (!/^https?:\/\//i.test(value) || /[\s\\\x7f]/.test(value) || value.includes("\0")) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}
function choices<T extends string>(values: FormDataEntryValue[], labels: Record<T, string>): T[] {
  if (
    values.some((value) => typeof value !== "string" || !Object.hasOwn(labels, value)) ||
    new Set(values).size !== values.length
  )
    throw new ScheduleError("invalid");
  return values as T[];
}
const presetTags = new Map(
  (Object.keys(scheduleTagLabels) as ScheduleTag[]).map((id) => [scheduleTagLabels[id].toLowerCase(), id]),
);

function readTags(data: FormData) {
  const tags = choices(data.getAll("tags"), scheduleTagLabels);
  const names = new Map<string, string>();
  const values = data.getAll("customTags");
  // Include a name typed immediately before Preview or Save, even without Add.
  const pending = data.get("newTag");
  if (pending !== null && pending !== "") values.push(pending);
  for (const value of values) {
    if (typeof value !== "string") throw new ScheduleError("tags");
    const name = normalizeTagName(value);
    if (!validTagName(name)) throw new ScheduleError("tags");
    const key = name.toLowerCase();
    const preset = presetTags.get(key);
    if (preset) {
      if (!tags.includes(preset)) tags.push(preset);
    } else if (!names.has(key)) names.set(key, name);
    if (tags.length + names.size > scheduleTagLimit) throw new ScheduleError("tags");
  }
  return { tags, customTags: [...names.values()] };
}

export function scheduleDraft(data: FormData): ScheduleItem {
  const { id, kind } = entryKey(data.get("kind"), data.get("id"));
  const title = field(data.get("title"), 1000);
  const noteFormat = data.get("noteFormat");
  if (!title || (noteFormat !== "plain" && noteFormat !== "markdown")) throw new ScheduleError("invalid");
  const time = field(data.get("time"), 2000);
  const labels = data.getAll("label"),
    urls = data.getAll("href");
  if (labels.length !== urls.length) throw new ScheduleError("links");
  const links: ScheduleLink[] = [];
  labels.forEach((value, i) => {
    const label = field(value, 500),
      href = field(urls[i], 8192);
    if (!label && !href) return;
    if (!label || !validScheduleUrl(href)) throw new ScheduleError("links");
    links.push({ label, href });
  });
  const common = {
    id,
    title,
    links,
    revision: data.get("operation") === "create" ? 1 : revision(data),
    noteFormat: noteFormat as ScheduleMeta["noteFormat"],
    location: field(data.get("location"), 4000) || undefined,
    note: field(data.get("note"), 40000) || undefined,
    ...readTags(data),
  };
  if (kind === "recurring") {
    const weekdays = choices(data.getAll("weekdays"), scheduleWeekdayLabels),
      status = data.get("status");
    const startsOn = day(data, "startsOn"),
      endsOn = day(data, "weeklyEnd");
    if (startsOn && endsOn && startsOn > endsOn) throw new ScheduleError("dates");
    if (!time || !weekdays.length || (status !== "confirmed" && status !== "trial"))
      throw new ScheduleError("weekly");
    return {
      ...common,
      kind,
      time,
      status,
      weekdays,
      startsOn,
      endsOn,
      estimate: "",
      instructor: field(data.get("instructor"), 1000) || undefined,
      section: field(data.get("section"), 500) || undefined,
    };
  }
  const { date, endsOn, estimate } = oneOffDates(data);
  const base = { ...common, kind, time: time || undefined, estimate } as const;
  return date ? { ...base, date, endsOn } : { ...base, month: estimateMonth(estimate) };
}

export function schedulePath(item: { kind: ScheduleKind; id: string }) {
  return "/schedule#schedule-" + item.kind + "-" + item.id;
}
