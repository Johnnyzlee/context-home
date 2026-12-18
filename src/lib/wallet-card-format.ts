import { billingCycleValues, dueCycleValues } from "@/lib/wallet-billing-cycle";
import { billMonthFromInput, billWorkflowStatus } from "@/lib/wallet-bill-view";
import { threadDate } from "@/lib/thread-format";
import {
  WalletError,
  walletText,
  walletUrl,
  walletAmount,
  type SubscriptionInput,
} from "@/lib/wallet-format";

export const cardTypes = {
  credit: "Credit card",
  credit_account: "Credit account",
  debit: "Debit card",
  "": "Not recorded",
};
export const cardRegions = {
  hk: "Hong Kong",
  mainland: "Mainland China",
  other: "Other",
  "": "Not recorded",
};
export const repaymentAccess = {
  "": "Not recorded",
  website: "Website",
  app: "App",
  other: "Other",
};
export const validityLabels = {
  "": "Not recorded",
  permanent: "Long-term",
  limited: "Limited-time",
};
export const registrationLabels = {
  "": "Not recorded",
  unnecessary: "No registration required",
  registered: "Registered",
  pending: "Not registered yet",
};
export type CardInput = SubscriptionInput;
function choice<T extends Record<string, string>>(
  value: string | undefined,
  labels: T,
): keyof T & string {
  const key = value ?? "";
  if (!Object.hasOwn(labels, key)) throw new WalletError("invalid-input");
  return key as keyof T & string;
}
export function cardDate(value: string | undefined, required = false) {
  const date = walletText(value, 10, required);
  if (date && !threadDate(date)) throw new WalletError("invalid-input");
  return date || null;
}
export function cardCurrency(value: string | undefined) {
  const currency = walletText(value, 3).toUpperCase();
  if (currency && !Intl.supportedValuesOf("currency").includes(currency))
    throw new WalletError("invalid-input");
  return currency || null;
}
export function cardValues(input: CardInput) {
  const last_four = walletText(input.last_four, 4);
  const day = walletText(input.usual_due_day, 2);
  const statementDay = walletText(input.usual_statement_day, 2);
  if (
    (last_four && !/^\d{4}$/.test(last_four)) ||
    (day && !/^(?:[1-9]|[12]\d|3[01])$/.test(day)) ||
    (statementDay && !/^(?:[1-9]|[12]\d|3[01])$/.test(statementDay))
  )
    throw new WalletError("invalid-input");
  const access_type = choice(input.access_type, repaymentAccess);
  const access_value = walletText(input.access_value, 2000);
  if (Boolean(access_type) !== Boolean(access_value))
    throw new WalletError("invalid-input");
  if (access_type === "website") walletUrl(access_value);
  if (!["active", "inactive"].includes(input.status ?? "active"))
    throw new WalletError("invalid-input");
  return {
    name: walletText(input.name, 160, true),
    issuer: walletText(input.issuer, 160),
    region: choice(input.region, cardRegions),
    card_type: choice(input.card_type, cardTypes),
    last_four,
    currency: cardCurrency(input.currency),
    usual_due_day: day ? Number(day) : null,
    usual_statement_day: statementDay ? Number(statementDay) : null,
    ...billingCycleValues(input),
    ...dueCycleValues(input),
    status: input.status ?? "active",
    access_type,
    access_value,
    access_notes: walletText(input.access_notes, 2000),
    notes: walletText(input.notes, 5000),
  };
}
export type BillFieldErrors = Partial<Record<"bill_month" | "period_starts_on" | "period_ends_on" | "issued_on" | "due_on" | "amount" | "currency" | "notes", string>>;
export class BillValidationError extends WalletError {
  constructor(public readonly fieldErrors: BillFieldErrors) { super("invalid-input"); }
}
export function billFieldErrors(input: CardInput): BillFieldErrors {
  const errors: BillFieldErrors = {};
  const month = billMonthFromInput(input).trim();
  if (!/^\d{4}-\d{2}$/.test(month))
    errors.bill_month = "Enter the year and month as YYYY-MM, for example 2026-11.";
  else if (!threadDate(`${month}-01`))
    errors.bill_month = "Use a year from 1900 to 2100 and a month from 01 to 12.";
  for (const name of ["period_starts_on", "period_ends_on", "issued_on", "due_on"] as const) {
    try { cardDate(input[name]); } catch { errors[name] = "Enter a valid date from 1900-01-01 to 2100-12-31."; }
  }
  const start = input.period_starts_on?.trim(), end = input.period_ends_on?.trim();
  if (!errors.period_starts_on && !errors.period_ends_on && start && end && start > end)
    errors.period_ends_on = "Spending period end must be on or after its start date.";
  const amount = (input.amount ?? "").trim(), currency = (input.currency ?? "").trim().toUpperCase();
  if (amount && !/^\d{1,10}(\.\d{1,4})?$/.test(amount))
    errors.amount = "Enter a non-negative amount with up to 10 whole-number digits and 4 decimal places, without commas.";
  if (currency && !Intl.supportedValuesOf("currency").includes(currency))
    errors.currency = "Enter a supported three-letter currency code, for example HKD, CNY or USD.";
  if (amount && !currency) errors.currency = "Enter the currency for this amount.";
  if (!amount && currency) errors.amount = "Enter an amount, or clear the currency if the amount is unknown.";
  try { walletText(input.notes, 5000); } catch { errors.notes = "Use at most 5,000 characters and remove unsupported null characters."; }
  return errors;
}
export function billValues(input: CardInput) {
  const errors = billFieldErrors(input);
  if (Object.keys(errors).length) throw new BillValidationError(errors);
  return {
    bill_month: walletText(billMonthFromInput(input), 7, true),
    period_starts_on: cardDate(input.period_starts_on),
    period_ends_on: cardDate(input.period_ends_on),
    issued_on: cardDate(input.issued_on),
    due_on: cardDate(input.due_on),
    ...walletAmount(input),
    notes: walletText(input.notes, 5000),
  };
}
export function repaymentValues(input: CardInput) {
  const money = walletAmount(input);
  if (money.amount === null || decimalUnits(money.amount) <= BigInt(0))
    throw new WalletError("invalid-input");
  return {
    paid_on: cardDate(input.paid_on, true)!,
    amount: money.amount,
    currency: money.currency!,
    notes: walletText(input.notes, 5000),
  };
}
export function benefitValues(input: CardInput) {
  const validity = choice(input.validity, validityLabels);
  const starts_on = cardDate(input.starts_on),
    ends_on = cardDate(input.ends_on);
  const registration = choice(input.registration, registrationLabels);
  const register_by = cardDate(input.register_by),
    registered_on = cardDate(input.registered_on);
  if (
    (starts_on && ends_on && ends_on < starts_on) ||
    (validity === "permanent" && ends_on) ||
    (registered_on && registration !== "registered") ||
    (registration === "unnecessary" && register_by)
  )
    throw new WalletError("invalid-input");
  return {
    title: walletText(input.title, 160, true),
    rules: walletText(input.rules, 10000),
    validity,
    starts_on,
    ends_on,
    registration,
    register_by,
    registered_on,
    source_url: walletUrl(walletText(input.source_url, 2000)),
    notes: walletText(input.notes, 5000),
  };
}
// Integer units retain four fractional digits without floating-point arithmetic.
export function decimalUnits(value: string) {
  if (!/^\d+(\.\d{1,4})?$/.test(value)) throw new WalletError("invalid-input");
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * BigInt(10000) + BigInt(fraction.padEnd(4, "0"));
}
export function unitsDecimal(value: bigint) {
  const positive = value < BigInt(0) ? -value : value;
  const fraction = String(positive % BigInt(10000))
    .padStart(4, "0")
    .replace(/0+$/, "");
  return `${value < BigInt(0) ? "-" : ""}${positive / BigInt(10000)}${fraction ? `.${fraction}` : ""}`;
}
export function cardMoney(amount: string | null, currency: string | null) {
  if (amount === null) return "Not recorded";
  const exact = unitsDecimal(decimalUnits(amount));
  const [whole, fraction] = exact.split(".");
  return `${currency ?? ""} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${fraction ? `.${fraction}` : ""}`.trim();
}
export function billProgress(
  bill: { amount: string | null; paid: string; due_on: string | null },
  today: string,
) {
  const paid = decimalUnits(bill.paid);
  const due = bill.amount === null ? null : decimalUnits(bill.amount);
  const remaining =
    due === null ? null : unitsDecimal(due > paid ? due - paid : BigInt(0));
  const settled = due !== null && paid >= due;
  const status =
    due === null
      ? "Details incomplete"
      : settled
        ? "Recorded paid in full"
        : paid > BigInt(0)
          ? "Partially paid"
          : "Unpaid";
  let notice = "";
  if (!settled && bill.due_on) {
    const days = Math.round(
      (Date.parse(bill.due_on) - Date.parse(today)) / 86400000,
    );
    notice =
      days < 0
        ? "Overdue"
        : days === 0
          ? "Due today"
          : `Due in ${days} day${days === 1 ? "" : "s"}`;
  }
  return { remaining, status, notice, settled, workflowStatus: billWorkflowStatus(settled, bill.due_on, today) };
}
export function benefitState(
  benefit: {
    starts_on: string | null;
    ends_on: string | null;
    validity: string;
  },
  today: string,
) {
  if (benefit.ends_on && benefit.ends_on < today) return "Ended";
  if (benefit.starts_on && benefit.starts_on > today) return "Upcoming";
  return (
    validityLabels[benefit.validity as keyof typeof validityLabels] ||
    "Not recorded"
  );
}
