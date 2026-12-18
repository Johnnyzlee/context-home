export const quantFields = {
  full_time: "Full-time",
  internship: "Internship",
  notes: "Notes",
  record: "Record",
} as const;
export type QuantField = keyof typeof quantFields;
export const quantKinds = {
  unsorted: "Unsorted material",
  official: "Official source",
  experience: "Community / conversation",
  reflection: "Personal reflection",
} as const;
export const quantTopics = {
  general: "General",
  recruiting: "Recruiting",
  compensation: "Compensation",
  interview: "Interview",
  preparation: "Fit & preparation",
} as const;
export const QUANT_ROOT = "/career/quant";
export function quantId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}
export function quantUrl(value: string) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? value
      : "";
  } catch {
    return "";
  }
}
export function quantBack(value: string, root: string = QUANT_ROOT) {
  try {
    const url = new URL(value, "https://workspace.invalid");
    if (url.origin !== "https://workspace.invalid" || url.pathname !== root)
      return root;
    const query = new URLSearchParams();
    for (const key of ["q", "role", "page", "view"]) {
      const item = url.searchParams.get(key);
      if (item) query.set(key, item.slice(0, 200));
    }
    for (const key of ["location", "track"] as const) {
      for (const item of positionSelection(key, url.searchParams.getAll(key)))
        query.append(key, item);
    }
    return `${root}${query.size ? `?${query}` : ""}`;
  } catch {
    return root;
  }
}
export function quantLang(value: string) {
  return /[\u3400-\u9fff]/.test(value) ? "zh-CN" : undefined;
}

export const positionTracks = {
  summer: "Summer internship",
  intern: "Internship",
  "off-cycle": "Off-cycle internship",
  winter: "Winter internship",
  "full-time": "Full-time",
} as const;

export const positionStatuses = {
  listed: "Listed",
  check: "Details to confirm",
  watch: "Watchlist",
  closed: "Closed",
} as const;

export const researchViews = {
  all: "All positions",
  companies: "All companies",
} as const;

export function researchView(view?: string, role?: string) {
  // Existing bookmarks with only a company role predate the view switcher.
  return view === "companies" || (!view && role) ? "companies" : "all";
}

export function positionSelection(
  key: "location" | "track",
  raw?: string | string[],
) {
  const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return [
    ...new Set(
      items
        .map((x) => x.trim())
        .filter(
          (x) =>
            x &&
            x.length <= 100 &&
            !x.includes("\0") &&
            (key === "location" || Object.hasOwn(positionTracks, x)),
        ),
    ),
  ];
}
