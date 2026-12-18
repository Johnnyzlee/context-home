import { cardDate } from "@/lib/wallet-card-format";
import { WalletError, walletText, walletUrl, type SubscriptionInput } from "@/lib/wallet-format";

export const MEMBERSHIPS = "/wallet/memberships";

export function membershipValues(input: SubscriptionInput) {
  const points = walletText(input.points, 19);
  if (points && !/^\d{1,14}(\.\d{1,4})?$/.test(points)) throw new WalletError("invalid-input");
  return {
    name: walletText(input.name, 160, true),
    category: walletText(input.category, 60),
    member_number: walletText(input.member_number, 320),
    tier: walletText(input.tier, 100),
    tier_ends_on: cardDate(input.tier_ends_on),
    points: points || null,
    unit: walletText(input.unit, 60),
    checked_on: cardDate(input.checked_on),
    next_expiry: cardDate(input.next_expiry),
    manage_url: walletUrl(walletText(input.manage_url, 2000)),
    notes: walletText(input.notes, 5000),
  };
}

// Avoid rounding large balances through a JavaScript number.
export function formatPoints(value: string, useGrouping = true) {
  const [whole, fraction] = value.split(".");
  const decimal = fraction?.replace(/0+$/, "");
  return BigInt(whole).toLocaleString("en", { useGrouping }) + (decimal ? "." + decimal : "");
}

export function membershipCategories(values: string | string[] = []) {
  const selected = new Map<string, string>();
  for (const item of Array.isArray(values) ? values : [values]) {
    const label = walletText(item, 60);
    if (label && !selected.has(label.toLowerCase())) selected.set(label.toLowerCase(), label);
  }
  return [...selected.values()];
}

export function membershipPath(q = "", page = 1, category: string | string[] = []) {
  const params = new URLSearchParams();
  if (q) params.set("q", q.trim().slice(0, 200));
  for (const item of membershipCategories(category)) params.append("category", item);
  if (Number.isSafeInteger(page) && page > 1) params.set("page", String(page));
  return MEMBERSHIPS + (params.size ? "?" + params : "");
}
