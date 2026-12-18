import { threadDate } from "@/lib/thread-format";

export const WALLET_ROOT = "/wallet";
export type SubscriptionInput = Record<string, string>;
export class WalletError extends Error {
  constructor(public readonly code: "invalid-input" | "conflict" | "not-found" | "storage-unavailable") {
    super(code);
  }
}
export function walletId(value: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
    throw new WalletError("invalid-input");
  return value;
}
export function walletRevision(value: string) {
  if (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483646) throw new WalletError("invalid-input");
  return Number(value);
}
export function walletText(value: string | undefined, limit: number, required = false) {
  const result = (value ?? "").replace(/\r\n?/g, "\n").trim();
  if ((required && !result) || result.length > limit || result.includes("\0"))
    throw new WalletError("invalid-input");
  return result;
}
export function walletUrl(value: string) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return value;
  } catch {
    /* Reject malformed links. */
  }
  throw new WalletError("invalid-input");
}
export function walletBack(value = "") {
  try {
    const url = new URL(value, "https://workspace.invalid");
    if (url.origin !== "https://workspace.invalid" || url.pathname !== WALLET_ROOT) return WALLET_ROOT;
    const query = new URLSearchParams();
    const q = url.searchParams.get("q")?.trim().slice(0, 200);
    const page = url.searchParams.get("page");
    if (q) query.set("q", q);
    if (page && /^[1-9]\d{0,6}$/.test(page)) query.set("page", page);
    return `${WALLET_ROOT}${query.size ? `?${query}` : ""}`;
  } catch {
    return WALLET_ROOT;
  }
}
export function subscriptionValues(input: SubscriptionInput) {
  const service = walletText(input.service, 160, true);
  const plan = walletText(input.plan, 160);
  const account = walletText(input.account, 320);
  const renewal = input.auto_renew ?? "";
  const date = walletText(input.date, 10);
  if (
    !["", "yes", "no"].includes(renewal) ||
    (input.date_kind ?? "") !== renewal ||
    (date && !threadDate(date))
  )
    throw new WalletError("invalid-input");
  const { amount, currency } = walletAmount(input);
  let interval: number | null = null;
  let unit: string | null = null;
  if (input.cycle === "monthly") {
    interval = 1;
    unit = "month";
  } else if (input.cycle === "yearly") {
    interval = 1;
    unit = "year";
  } else if (
    input.cycle === "custom" &&
    /^[1-9]\d{0,2}$/.test(input.interval) &&
    ["day", "week", "month", "year"].includes(input.unit)
  ) {
    interval = Number(input.interval);
    unit = input.unit;
  } else if (input.cycle) throw new WalletError("invalid-input");
  return {
    service,
    plan,
    account,
    amount: amount || null,
    currency: currency || null,
    interval,
    unit,
    auto_renew: renewal ? renewal === "yes" : null,
    date: date || null,
    payment_method: walletText(input.payment_method, 300),
    manage_url: walletUrl(walletText(input.manage_url, 2000)),
    notes: walletText(input.notes, 5000),
  };
}
export function walletAmount(input: SubscriptionInput) {
  const amount = walletText(input.amount, 15);
  const currency = walletText(input.currency, 3).toUpperCase();
  if (amount) {
    if (!/^\d{1,10}(\.\d{1,4})?$/.test(amount) || !Intl.supportedValuesOf("currency").includes(currency))
      throw new WalletError("invalid-input");
  } else if (currency) throw new WalletError("invalid-input");
  return { amount: amount || null, currency: currency || null };
}
export function walletHistoryValues(input: SubscriptionInput) {
  const date = walletText(input.event_date, 10);
  if (date && !threadDate(date)) throw new WalletError("invalid-input");
  return {
    title: walletText(input.title, 160, true),
    event_date: date || null,
    ...walletAmount(input),
    email_url: walletUrl(walletText(input.email_url, 2000)),
    notes: walletText(input.notes, 5000),
  };
}
export function walletHistoryPath(subscriptionId: string, back: string, page = 1) {
  const query = new URLSearchParams({ back: walletBack(back) });
  if (Number.isSafeInteger(page) && page > 1) query.set("page", String(page));
  return `/wallet/${walletId(subscriptionId)}/history?${query}`;
}
export function walletHistoryAmount(record: { amount: string | null; currency: string | null }) {
  return record.amount === null
    ? "Amount not recorded"
    : `${record.currency} ${new Intl.NumberFormat("en", { maximumFractionDigits: 4 }).format(Number(record.amount))}`;
}
export function subscriptionPrice(
  record: {
    amount: string | null;
    currency: string | null;
    billing_interval: number | null;
    billing_unit: string | null;
  },
  zh = false,
) {
  const price =
    record.amount === null
      ? "Price not recorded"
      : `${record.currency} ${new Intl.NumberFormat("en", { maximumFractionDigits: 4 }).format(Number(record.amount))}`;
  if (zh) {
    const units: Record<string, string> = { day: "天", week: "周", month: "月", year: "年" };
    const duration = record.billing_interval;
    return (
      (record.amount === null ? "未记录价格" : price) +
      (duration && record.billing_unit
        ? " / " + (duration === 1 ? "" : duration + " ") + units[record.billing_unit]
        : " · 未记录周期")
    );
  }
  const cycle =
    record.billing_interval === null
      ? null
      : record.billing_interval === 1
        ? record.billing_unit
        : `${record.billing_interval} ${record.billing_unit}s`;
  return cycle ? `${price} / ${cycle}` : `${price} · Cycle not recorded`;
}
export function subscriptionDateNotice(autoRenew: boolean | null, date: string | null, today: string) {
  if (!date || date >= today) return "";
  return autoRenew === true ? "Update billing date" : autoRenew === false ? "Ended" : "Check renewal details";
}
