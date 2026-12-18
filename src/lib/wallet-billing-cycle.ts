import { WalletError } from "@/lib/wallet-format";
import { billMonth } from "@/lib/wallet-bill-view";
import { threadDate } from "@/lib/thread-format";

export type BillingCycle = {
  period_start_day: number | null;
  period_end_day: number | null;
  period_end_month_offset: number | null;
  usual_statement_day: number | null;
  statement_month_offset: number | null;
};
export type DueCycle = { usual_due_day: number | null; due_month_offset: number | null };
export function hasDueCycle(cycle: DueCycle) {
  return cycle.usual_due_day != null && cycle.due_month_offset != null;
}
export function dueCycleValues(input: Record<string, string | undefined>) {
  const offset = input.due_month_offset?.trim() ?? "";
  if (!offset) return { due_month_offset: null };
  if (!/^[0-2]$/.test(offset) || !/^(?:[1-9]|[12]\d|3[01])$/.test(input.usual_due_day?.trim() ?? ""))
    throw new WalletError("invalid-input");
  const statementOffset = input.statement_month_offset?.trim();
  if (statementOffset && (+offset < +statementOffset || (+offset === +statementOffset && +input.usual_due_day! < +input.usual_statement_day!)))
    throw new WalletError("invalid-input");
  return { due_month_offset: +offset };
}
function monthDate(month: string, offset: number, day: number) {
  billMonth(month);
  const [year, monthNumber] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, monthNumber + offset, 0)).getUTCDate();
  const value = new Date(Date.UTC(year, monthNumber - 1 + offset, Math.min(day,last))).toISOString().slice(0,10);
  if (!threadDate(value)) throw new WalletError("invalid-input");
  return value;
}
export function dueCycleDate(month: string, cycle: DueCycle) {
  if (!hasDueCycle(cycle)) throw new WalletError("invalid-input");
  return monthDate(month, cycle.due_month_offset!, cycle.usual_due_day!);
}
export function hasBillingCycle(cycle: BillingCycle) {
  return Object.values(cycleFields(cycle)).every(value => value !== null && value !== undefined);
}
function cycleFields(cycle: BillingCycle): BillingCycle {
  return { period_start_day: cycle.period_start_day, period_end_day: cycle.period_end_day,
    period_end_month_offset: cycle.period_end_month_offset, usual_statement_day: cycle.usual_statement_day,
    statement_month_offset: cycle.statement_month_offset };
}
export function billingCycleValues(input: Record<string, string | undefined>) {
  const integer = (name: string, min: number, max: number) => {
    const value = input[name]?.trim() ?? "";
    if (!value) return null;
    if (!/^\d{1,2}$/.test(value) || +value < min || +value > max) throw new WalletError("invalid-input");
    return +value;
  };
  const fields = {
    period_start_day: integer("period_start_day",1,31),
    period_end_day: integer("period_end_day",1,31),
    period_end_month_offset: integer("period_end_month_offset",0,1),
    statement_month_offset: integer("statement_month_offset",0,2),
  };
  if (Object.values(fields).some(value => value !== null)) {
    const cycle = { ...fields, usual_statement_day: integer("usual_statement_day",1,31) };
    if (!hasBillingCycle(cycle)) throw new WalletError("invalid-input");
    if ((cycle.period_end_month_offset === 0 && cycle.period_start_day! > cycle.period_end_day!) ||
        cycle.statement_month_offset! < cycle.period_end_month_offset! ||
        (cycle.statement_month_offset === cycle.period_end_month_offset && cycle.usual_statement_day! < cycle.period_end_day!))
      throw new WalletError("invalid-input");
  }
  return fields;
}
export function billingCycleDates(month: string, cycle: BillingCycle) {
  billMonth(month);
  if (!hasBillingCycle(cycle)) throw new WalletError("invalid-input");
  const date = (offset: number, day: number) => monthDate(month, offset, day);
  return { period_starts_on: date(0,cycle.period_start_day!),
    period_ends_on: date(cycle.period_end_month_offset!,cycle.period_end_day!),
    issued_on: date(cycle.statement_month_offset!,cycle.usual_statement_day!) };
}
export function acceptsCardBills(type: string) { return type === "credit" || type === "credit_account"; }
