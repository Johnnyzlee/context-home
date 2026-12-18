export const radarLimits = {
  title: 240,
  category: 80,
  location: 240,
  notes: 20000,
  label: 120,
  dates: 40,
  links: 20,
};

export const radarErrors = {
  invalid: "Enter a title and check the field lengths.",
  dates: "Check each date. The end must follow the start, including the time.",
  zone: "Choose a listed time zone. If the clock changes at this time, enter an unambiguous time or use UTC.",
  expiration: "Choose when to expire this item. Select a different option before removing the chosen date.",
  tags: "Use up to 12 tags of 1–30 characters each.",
  links: "Use up to 20 HTTP or HTTPS links without login details. Each link needs a URL.",
  conflict: "This item changed, was deleted or was already saved. Check Radar before trying again.",
  unavailable: "We couldn’t confirm the change. Check Radar before trying again.",
};

export class RadarError extends Error {
  constructor(
    readonly code: keyof typeof radarErrors,
    readonly dateIndex?: number,
  ) {
    super(code);
  }
}

export function radarId(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value)) {
    throw new RadarError("invalid");
  }
  return value;
}

export const radarTabs = { all: "All", upcoming: "Upcoming", someday: "Someday", archive: "Archive" };
export type RadarTab = keyof typeof radarTabs;
export type RadarView = ReturnType<typeof radarView>;
type Params = Record<string, string | string[] | undefined>;

export function radarView({ tab, q, category, tag, page }: Params) {
  function text(value: unknown, limit: number) {
    return typeof value === "string"
      ? value
          .replace(/[\0\r\n]/g, " ")
          .trim()
          .slice(0, limit)
      : "";
  }
  const number = Number(page);
  return {
    tab: typeof tab === "string" && Object.hasOwn(radarTabs, tab) ? (tab as RadarTab) : ("all" as const),
    q: text(q, 200),
    category: text(category, radarLimits.category),
    tag: text(tag, 30),
    page: Number.isSafeInteger(number) && number > 0 ? number : 1,
  };
}

export function radarQuery(view: RadarView) {
  const params = new URLSearchParams();
  if (view.tab !== "all") params.set("tab", view.tab);
  if (view.q) params.set("q", view.q);
  if (view.category) params.set("category", view.category);
  if (view.tag) params.set("tag", view.tag);
  if (view.page > 1) params.set("page", String(view.page));
  return params;
}

export function radarPath(view: RadarView, path = "/radar", saved?: string) {
  const params = radarQuery(view);
  if (saved) params.set("saved", radarId(saved));
  return path + (params.size ? "?" + params : "");
}
