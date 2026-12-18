import "server-only";
import { normalizeTagName, scheduleTagLimit, validScheduleUrl, validTagName } from "@/lib/schedule-format";
import { compareDates, resolveDate } from "@/lib/radar-dates";
import { RadarError, radarId, radarLimits as limits } from "@/lib/radar-format";

function text(raw: unknown, limit: number, multiline = false) {
  if (raw == null) return "";
  if (typeof raw !== "string") throw new RadarError("invalid");
  const value = raw.replace(/\r\n?/g, "\n").trim();
  if (value.length > limit || value.includes("\0") || (!multiline && /\p{Cc}/u.test(value))) {
    throw new RadarError("invalid");
  }
  return value;
}

function readTags(data: FormData) {
  const names = new Map<string, string>();
  const tags = data.getAll("customTags");
  const pending = data.get("newTag");
  if (pending) tags.push(pending);
  for (const tag of tags) {
    if (typeof tag !== "string") throw new RadarError("tags");
    const name = normalizeTagName(tag);
    if (!validTagName(name)) throw new RadarError("tags");
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
    if (names.size > scheduleTagLimit) throw new RadarError("tags");
  }
  return [...names.values()];
}

function readLinks(data: FormData) {
  const labels = data.getAll("label");
  const urls = data.getAll("href");
  if (labels.length !== urls.length || urls.length > limits.links) throw new RadarError("links");
  return urls.flatMap((raw, i) => {
    const label = text(labels[i], 500);
    const href = text(raw, 8192);
    if (!href && !label) return [];
    if (!validScheduleUrl(href)) throw new RadarError("links");
    return [{ label, href }];
  });
}

export function radarFields(data: FormData) {
  const title = text(data.get("title"), limits.title);
  if (!title) throw new RadarError("invalid");
  const ids = data.getAll("dateId").map(radarId);
  if (ids.length > limits.dates || new Set(ids).size !== ids.length) throw new RadarError("dates");
  const dates = ids
    .map((id, index) => {
      try {
        const field = (key: string, max = 10) => text(data.get(id + "." + key), max);
        return resolveDate({
          id,
          label: field("label", limits.label),
          date: field("date"),
          endDate: field("endDate"),
          time: field("time"),
          endTime: field("endTime"),
          zone: field("zone", 80),
        });
      } catch (error) {
        if (!(error instanceof RadarError)) throw error;
        throw new RadarError(error.code === "invalid" ? "dates" : error.code, index);
      }
    })
    .sort(compareDates);
  const expiration = data.get("expiration");
  if (
    data.getAll("expiration").length !== 1 ||
    typeof expiration !== "string" ||
    (expiration !== "last" && expiration !== "never" && !ids.includes(expiration))
  ) {
    throw new RadarError("expiration");
  }
  return {
    title,
    category: normalizeTagName(text(data.get("category"), limits.category)),
    location: text(data.get("location"), limits.location),
    notes: text(data.get("notes"), limits.notes, true),
    tags: readTags(data),
    links: readLinks(data),
    dates,
    expiration,
  };
}

export function radarRevision(data: FormData) {
  const raw = data.get("revision");
  if (typeof raw !== "string" || !/^[1-9]\d{0,9}$/.test(raw) || Number(raw) > 2147483647) {
    throw new RadarError("invalid");
  }
  return Number(raw);
}
