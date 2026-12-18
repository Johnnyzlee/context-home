import "server-only";
import { Temporal } from "@js-temporal/polyfill";
import { HONG_KONG_TIME_ZONE } from "@/lib/calendar";
import { isIsoCalendarDate } from "@/lib/diary-format";
import { RadarError } from "@/lib/radar-format";

export const radarZones = Array.from(
  new Set([HONG_KONG_TIME_ZONE, "AoE", "UTC", ...Intl.supportedValuesOf("timeZone")]),
);

type DateFields = {
  id: string;
  label: string;
  date: string;
  endDate: string;
  time: string;
  endTime: string;
  zone: string;
};
export type RadarDate = ReturnType<typeof resolveDate>;

// Keep the original wall times for display/editing. Only the server computes
// the ordering and expiry instants, once per save, never from hidden hints.
export function resolveDate(fields: DateFields) {
  const { date, endDate, time, endTime } = fields;
  const zone = fields.zone || HONG_KONG_TIME_ZONE;
  if (!radarZones.includes(zone)) throw new RadarError("zone");
  const timeZone = zone === "AoE" ? "-12:00" : zone;
  if (
    !isIsoCalendarDate(date) ||
    date.startsWith("0000") ||
    (endDate && (!isIsoCalendarDate(endDate) || endDate < date)) ||
    [time, endTime].some((value) => value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))
  ) {
    throw new RadarError("dates");
  }

  const first = Temporal.PlainDate.from(date);
  const last = endDate ? Temporal.PlainDate.from(endDate) : first;
  function instant(day: Temporal.PlainDate, clock?: string) {
    try {
      const zoned = clock
        ? day.toPlainDateTime(clock).toZonedDateTime(timeZone, { disambiguation: "reject" })
        : day.toZonedDateTime(timeZone);
      if (!zoned.toPlainDate().equals(day)) throw new RadarError("zone");
      return zoned.epochMilliseconds;
    } catch {
      throw new RadarError("zone");
    }
  }

  const dayStart = instant(first);
  // End-only time on a single date is an exact deadline, not a midnight start.
  const deadline = !!endTime && !time && !endDate;
  const until = endTime ? instant(last, endTime) : instant(last.add({ days: 1 }));
  const start = deadline ? until : time ? instant(first, time) : dayStart;
  if (!deadline && until <= start) throw new RadarError("dates");
  return { ...fields, zone, dayStart, start, until };
}

export type RadarTiming = {
  dates: RadarDate[];
  expiration: string;
  created: number;
  archived: number | null;
};

export const radarGroups = {
  current: "Today & ongoing",
  upcoming: "Upcoming",
  someday: "Someday",
  archive: "Archive",
};

type Phase = {
  group: keyof typeof radarGroups;
  rank: number;
  primary?: RadarDate;
  next?: RadarDate;
  expired?: boolean;
};

// Use the same visibility rule in the list and Overview. Exact deadlines
// coincide with their exclusive end. Two deadlines may share that instant.
export function radarWindow(
  { dates, expiration, archived }: Pick<RadarTiming, "dates" | "expiration" | "archived">,
  now: number,
) {
  const cutoff =
    expiration === "last"
      ? dates.reduce<RadarDate | undefined>(
          (latest, d) => (!latest || d.until > latest.until ? d : latest),
          undefined,
        )
      : dates.find((d) => d.id === expiration);
  const active =
    archived !== null || (cutoff && cutoff.until <= now)
      ? []
      : dates.filter((d) => d.until > now && (!cutoff || d.start < cutoff.until || d.until === cutoff.until));
  return { active, cutoff };
}

export function radarPhase(item: RadarTiming, now: number): Phase {
  const { expiration, created, archived } = item;
  if (archived !== null) return { group: "archive", rank: -archived };
  const { active, cutoff } = radarWindow(item, now);
  if (cutoff && cutoff.until <= now) {
    return { group: "archive", rank: -cutoff.until, primary: cutoff, expired: true };
  }
  if (!active.length) return { group: "someday", rank: -created };

  // Dates are stored by start. Today's untimed points sort first. A period
  // already in progress competes by its end, a future point by its start.
  const current = active.filter((d) => d.dayStart <= now);
  function rank(d: RadarDate) {
    if (!d.time && !d.endTime && !d.endDate) return d.dayStart;
    return d.start > now ? d.start : Math.min(d.until, cutoff?.until ?? Infinity);
  }
  const primary = current.length
    ? current.sort(
        (a, b) =>
          rank(a) - rank(b) || a.until - b.until || Number(b.id === expiration) - Number(a.id === expiration),
      )[0]
    : active[0];
  const next = active.find((d) => d !== primary && d.start > now);
  return { group: current.length ? "current" : "upcoming", rank: rank(primary), primary, next };
}

export function compareDates(a: RadarDate, b: RadarDate) {
  return (
    a.start - b.start || a.until - b.until || a.label.localeCompare(b.label, "en") || a.id.localeCompare(b.id)
  );
}
