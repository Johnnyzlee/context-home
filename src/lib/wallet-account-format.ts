import { threadDate } from "@/lib/thread-format";
import {
  WalletError,
  walletId,
  walletText,
  walletUrl,
  type SubscriptionInput,
} from "@/lib/wallet-format";

export const recordLabels = {
  topup: "Top-up",
  check: "Balance check",
  spending: "Spending",
  other: "Other",
};
export type AccountRecordType = keyof typeof recordLabels;

export const ACCOUNTS_ROOT = "/wallet/accounts";
export const accessLabels = {
  website: "Website",
  app: "App",
  wechat: "WeChat mini program",
};
export function accountBack(value = "") {
  try {
    const url = new URL(value, "https://workspace.invalid");
    if (
      url.origin !== "https://workspace.invalid" ||
      url.pathname !== ACCOUNTS_ROOT
    )
      return ACCOUNTS_ROOT;
    const query = new URLSearchParams();
    const q = url.searchParams.get("q")?.trim().slice(0, 200),
      page = url.searchParams.get("page");
    if (q) query.set("q", q);
    if (page && /^[1-9]\d{0,6}$/.test(page)) query.set("page", page);
    return `${ACCOUNTS_ROOT}${query.size ? `?${query}` : ""}`;
  } catch {
    return ACCOUNTS_ROOT;
  }
}
export function accountDecimal(value: string | undefined, signed = false) {
  const amount = walletText(value, 16);
  if (
    amount &&
    !(signed ? /^-?\d{1,10}(\.\d{1,4})?$/ : /^\d{1,10}(\.\d{1,4})?$/).test(
      amount,
    )
  )
    throw new WalletError("invalid-input");
  return amount || null;
}
export function accountValues(input: SubscriptionInput) {
  const balance = accountDecimal(input.balance, true);
  const currency = walletText(input.currency, 3).toUpperCase() || null;
  const date = walletText(input.balance_checked_on, 10) || null;
  if (
    (currency && !Intl.supportedValuesOf("currency").includes(currency)) ||
    (balance !== null && (!currency || !date)) ||
    (date && (!threadDate(date) || balance === null))
  )
    throw new WalletError("invalid-input");
  const access_type = walletText(input.access_type, 20);
  const access_value = walletText(input.access_value, 2000);
  if (
    !["", "website", "app", "wechat"].includes(access_type) ||
    Boolean(access_type) !== Boolean(access_value)
  )
    throw new WalletError("invalid-input");
  if (access_type === "website") walletUrl(access_value);
  return {
    name: walletText(input.name, 160, true),
    account_number: walletText(input.account_number, 320),
    balance,
    currency,
    balance_checked_on: date,
    access_type,
    access_value,
    notes: walletText(input.notes, 5000),
  };
}
// The legacy helper name and top-up routes remain compatible with saved links.
export function topupValues(input: SubscriptionInput) {
  const record_type = input.record_type ?? "topup";
  if (!Object.hasOwn(recordLabels, record_type))
    throw new WalletError("invalid-input");
  const event_date = walletText(input.event_date, 10);
  const description = walletText(
    input.description,
    160,
    record_type === "other",
  );
  const amount = accountDecimal(input.amount);
  const credited = accountDecimal(input.credited);
  const balance_after = accountDecimal(input.balance_after, true);
  const currency = walletText(input.currency, 3).toUpperCase() || null;
  if (
    !threadDate(event_date) ||
    (currency && !Intl.supportedValuesOf("currency").includes(currency)) ||
    (["topup", "spending"].includes(record_type) && amount === null) ||
    (record_type === "check" && (amount !== null || balance_after === null)) ||
    (record_type !== "topup" && credited !== null) ||
    ([amount, credited, balance_after].some((value) => value !== null) &&
      !currency)
  )
    throw new WalletError("invalid-input");
  return {
    record_type: record_type as AccountRecordType,
    description,
    event_date,
    amount,
    currency,
    credited,
    balance_after,
    payment_method: walletText(input.payment_method, 300),
    receipt_url: walletUrl(walletText(input.receipt_url, 2000)),
    notes: walletText(input.notes, 5000),
  };
}
export function topupsPath(accountId: string, back: string, page = 1) {
  const query = new URLSearchParams({ back: accountBack(back) });
  if (Number.isSafeInteger(page) && page > 1) query.set("page", String(page));
  return `${ACCOUNTS_ROOT}/${walletId(accountId)}/topups?${query}`;
}
export function accountMoney(amount: string | null, currency: string | null) {
  return amount === null
    ? "Not recorded"
    : `${currency} ${new Intl.NumberFormat("en", { maximumFractionDigits: 4 }).format(Number(amount))}`;
}
