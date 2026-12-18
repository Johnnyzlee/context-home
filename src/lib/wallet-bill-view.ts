import { WalletError } from "@/lib/wallet-format";
import { threadDate } from "@/lib/thread-format";

export const billStatusLabels = {
  pending: "Unpaid",
  paid: "Paid",
  automatic: "Automatically marked as paid",
};
export function billMonth(value: string) {
  if (!/^\d{4}-\d{2}$/.test(value) || !threadDate(`${value}-01`)) throw new WalletError("invalid-input");
  return value;
}
export function previousBillMonth(today: string) {
  if (!threadDate(today)) throw new WalletError("invalid-input");
  const [year, month] = today.split("-").map(Number);
  return `${month === 1 ? year - 1 : year}-${String(month === 1 ? 12 : month - 1).padStart(2, "0")}`;
}
export function selectedBillMonth(today: string, year?: string, month?: string) {
  const fallback = previousBillMonth(today);
  if (year === undefined && month === undefined) return fallback;
  const selected = billMonth(`${year ?? fallback.slice(0, 4)}-${month ?? fallback.slice(5)}`);
  if (+selected.slice(0, 4) < 2026 || +selected.slice(0, 4) > 2099) throw new WalletError("invalid-input");
  return selected;
}
export function billYears(selected: string) {
  // Keep old saved labels editable without rewriting them to the current range.
  return [...new Set([+selected.slice(0, 4), ...Array.from({ length: 74 }, (_, i) => i + 2026)])].sort((a,b)=>a-b);
}
export function billMonthFromInput(input: Record<string, string | undefined>) {
  return input.bill_year !== undefined || input.bill_month_number !== undefined
    ? `${input.bill_year ?? ""}-${input.bill_month_number ?? ""}`
    : input.bill_month ?? "";
}
export function billWorkflowStatus(settled: boolean, dueOn: string | null, today: string): keyof typeof billStatusLabels {
  return settled ? "paid" : dueOn && dueOn <= today ? "automatic" : "pending";
}
