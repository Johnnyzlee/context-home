export const limits = {
  name: 160, category: 80, brand: 120, model: 240, location: 200,
  specifications: 5000, notes: 5000,
};

export class InventoryError extends Error {
  constructor(readonly code: "invalid" | "conflict" | "unavailable") {
    super(code);
  }
}

export function itemId(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) {
    throw new InventoryError("invalid");
  }
  return value.toLowerCase();
}

export function itemRevision(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483647) {
    throw new InventoryError("invalid");
  }
  return Number(value);
}

export function itemFields(data: FormData) {
  function field(key: keyof typeof limits) {
    const raw = data.get(key) ?? "";
    if (typeof raw !== "string" || raw.includes("\0")) throw new InventoryError("invalid");
    const value = raw.replace(/\r\n?/g, "\n").trim();
    if (value.length > limits[key] || (key === "name" && !value) ||
      (key !== "specifications" && key !== "notes" && value.includes("\n"))) {
      throw new InventoryError("invalid");
    }
    return value;
  }
  return {
    name: field("name"), category: field("category"), brand: field("brand"),
    model: field("model"), location: field("location"),
    specifications: field("specifications"), notes: field("notes"),
  };
}

export type InventoryParams = Record<string, string | string[] | undefined>;
export type InventoryView = ReturnType<typeof inventoryView>;

export function inventoryView({ q, category, page }: InventoryParams) {
  // An explicit empty checkbox value means uncategorized. No boxes means all.
  const categories = new Map<string, string>();
  for (const value of Array.isArray(category) ? category : [category]) {
    if (value === undefined || value.length > limits.category || /[\r\n\0]/.test(value)) continue;
    const label = value.trim();
    categories.set(label.toLowerCase(), label);
  }
  const n = Number(page);
  return {
    q: typeof q === "string" ? q.replace(/[\0\r\n]/g, " ").trim().slice(0, 200) : "",
    categories: [...categories.values()],
    page: Number.isSafeInteger(n) && n > 0 ? n : 1,
  };
}

export function viewQuery(view: InventoryView) {
  const params = new URLSearchParams();
  if (view.q) params.set("q", view.q);
  for (const value of view.categories) params.append("category", value);
  if (view.page > 1) params.set("page", String(view.page));
  return params;
}

export function inventoryPath(view: InventoryView, path = "/inventory", saved?: string) {
  const params = viewQuery(view);
  if (saved) params.set("saved", saved);
  return path + (params.size ? "?" + params : "");
}
