import { benefitValues, type CardInput } from "@/lib/wallet-card-format";
import { WalletError, walletId, walletText } from "@/lib/wallet-format";

export const benefitWindowDays = 30;
export const benefitViews = {
  expiring: "Expiring soon",
  registration: "Register or check",
  ready: "Ready now",
  active: "Active",
  permanent: "Long-term",
  limited: "Limited-time",
  ended: "Ended",
  all: "All",
};
export type BenefitView = keyof typeof benefitViews;

export function isBenefitView(value: string): value is BenefitView {
  return Object.hasOwn(benefitViews, value);
}

// Both inputs are ISO calendar dates. UTC keeps the difference in whole days.
export function benefitCountdown(date: string, today: string) {
  const days = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  if (days < 0) return "Deadline passed";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

export function benefitAssociation(value: string | undefined) {
  if (!value) return { card_id: null, account_id: null, membership_id: null };
  const [kind, id, extra] = value.split(":");
  if (extra !== undefined || !["credit", "balance", "membership"].includes(kind))
    throw new WalletError("invalid-input");
  const validId = walletId(id);
  return {
    card_id: kind === "credit" ? validId : null,
    account_id: kind === "balance" ? validId : null,
    membership_id: kind === "membership" ? validId : null,
  };
}
export function walletBenefitValues(input: CardInput) {
  return {
    ...benefitValues(input),
    provider_name: walletText(input.provider_name, 160),
    ...benefitAssociation(input.association),
  };
}
