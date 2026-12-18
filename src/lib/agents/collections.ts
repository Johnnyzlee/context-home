import "server-only";
import { limits } from "@/lib/inventory-format";
import { moduleInfo, type Module, type ModuleAccess } from "@/lib/agents/modules";
import { check, type Policy } from "@/lib/agents/policy";

export type Field = {
  kind: "text" | "date" | "flag" | "interval" | "choice" | "parent";
  max?: number;
  values?: string[];
  required?: boolean;
  nullable?: boolean;
  parent?: string;
};
type Fields = Record<string, Field>;
export type Collection = {
  module: Module;
  label: string;
  // Only constants declared below may supply identifiers or SQL fragments.
  table?: string;
  order?: string;
  fields?: Fields;
  extra?: string;
};
const text = (max: number, required = false): Field => ({ kind: "text", max, required });
const choice = (...values: string[]): Field => ({ kind: "choice", values });
const parent = (path: string): Field => ({ kind: "parent", parent: path, required: true });
const date: Field = { kind: "date", nullable: true };
const amount: Field = { ...text(16), nullable: true };
const currency: Field = { ...text(3), nullable: true };
const name = text(160, true);
const body = text(20000, true);

const collections: Record<string, Collection> = {
  radar: { module: "radar", label: "Radar" },
  career: {
    module: "career",
    label: "Applications",
    fields: {
      organization: text(300, true),
      role: text(300, true),
      track: text(300, true),
      location: text(300),
      current_status: text(20000),
      next_step: text(20000),
      notes: text(23000),
      passed: { kind: "flag" },
    },
  },
  "career/activities": { module: "career", label: "Activities" },
  "career/companies": { module: "career", label: "Companies" },
  "career/positions": { module: "career", label: "Positions" },
  "career/materials": { module: "career", label: "Research materials" },
  threads: {
    module: "threads",
    label: "Threads",
    table: "workspace_threads",
    order: "updated_at DESC",
    fields: { title: name, description: text(5000) },
    extra: `r.status,r.content_format AS "contentFormat",r.review_on::text AS "reviewOn",
      ARRAY(SELECT t.name FROM thread_tags t JOIN thread_tag_assignments a ON a.tag_id=t.id
        WHERE a.thread_id=r.id ORDER BY lower(t.name),t.id) AS tags`,
  },
  "threads/events": {
    module: "threads",
    label: "Events",
    table: "thread_events",
    order:
      "coalesce(event_date,(created_at AT TIME ZONE 'Asia/Hong_Kong')::date) DESC,updated_at DESC,created_at DESC",
    fields: {
      thread_id: parent("threads"),
      kind: choice("update", "reflection", "email"),
      title: text(160),
      event_date: date,
      body,
    },
    extra: `r.content_format AS "contentFormat",r.from_status AS "fromStatus",r.to_status AS "toStatus",r.created_at AS "createdAt"`,
  },
  "threads/comments": {
    module: "threads",
    label: "Comments",
    table: "thread_comments",
    order: "created_at",
    fields: { event_id: parent("threads/events"), body: text(5000, true) },
    extra: `r.content_format AS "contentFormat",r.created_at AS "createdAt"`,
  },
  diary: {
    module: "diary",
    label: "Diary entries",
    table: "diary_entries",
    order: "diary_date DESC",
    fields: { diary_date: { kind: "date", required: true }, body },
  },
  "diary/messages": {
    module: "diary",
    label: "Follow-up messages",
    table: "diary_messages",
    order: "created_at",
    fields: { entry_id: parent("diary"), body: text(5000, true) },
    extra: `r.created_at AS "createdAt"`,
  },
  wallet: {
    module: "wallet",
    label: "Subscriptions",
    table: "wallet_subscriptions",
    order: "date NULLS LAST,lower(service)",
    fields: {
      service: name,
      plan: text(160),
      amount,
      currency,
      date,
      billing_interval: { kind: "interval", nullable: true },
      billing_unit: { ...choice("day", "week", "month", "year"), nullable: true },
      auto_renew: { kind: "flag", nullable: true },
    },
  },
  "wallet/history": {
    module: "wallet",
    label: "Subscription history",
    table: "wallet_subscription_history",
    order: "event_date DESC NULLS LAST,created_at DESC",
    extra: `r.title,r.event_date::text AS "eventDate",r.amount::text,r.currency,${reference("subscription_id")} AS "subscriptionId"`,
  },
  "wallet/balances": {
    module: "wallet",
    label: "Balances",
    table: "wallet_accounts",
    order: "lower(name)",
    fields: { name, balance: amount, currency, balance_checked_on: date },
  },
  "wallet/records": {
    module: "wallet",
    label: "Balance records",
    table: "wallet_account_topups",
    order: "event_date DESC,created_at DESC",
    extra: `${reference("account_id")} AS "accountId",r.event_date::text AS "eventDate",r.record_type AS "recordType",
      r.description,r.amount::text,r.currency,r.credited::text,r.balance_after::text AS "balanceAfter"`,
  },
  "wallet/credit": {
    module: "wallet",
    label: "Credit accounts",
    table: "wallet_cards",
    order: "lower(name)",
    fields: {
      name,
      issuer: text(160),
      region: choice("", "hk", "mainland", "other"),
      card_type: choice("", "credit", "debit", "credit_account"),
    },
    extra: `r.status,r.currency,r.usual_due_day AS "usualDueDay"`,
  },
  "wallet/bills": {
    module: "wallet",
    label: "Bills",
    table: "wallet_card_bills",
    order: "bill_month DESC",
    extra: `${reference("card_id")} AS "cardId",r.bill_month AS "billMonth",r.due_on::text AS "dueOn",
      r.issued_on::text AS "issuedOn",r.amount::text,r.currency`,
  },
  "wallet/repayments": {
    module: "wallet",
    label: "Repayments",
    table: "wallet_card_repayments",
    order: "paid_on DESC,created_at DESC",
    extra: `${reference("bill_id")} AS "billId",r.paid_on::text AS "paidOn",r.amount::text`,
  },
  "wallet/memberships": {
    module: "wallet",
    label: "Memberships",
    table: "wallet_memberships",
    order: "lower(name)",
    fields: {
      name,
      category: text(60),
      tier: text(100),
      tier_ends_on: date,
      points: { ...text(19), nullable: true },
      unit: text(60),
      checked_on: date,
      next_expiry: date,
    },
  },
  "wallet/benefits": {
    module: "wallet",
    label: "Benefits & offers",
    table: "wallet_card_benefits",
    order: "ends_on NULLS LAST,lower(title)",
    fields: {
      title: name,
      provider_name: text(160),
      rules: text(10000),
      validity: choice("", "permanent", "limited"),
      starts_on: date,
      ends_on: date,
      registration: choice("", "unnecessary", "registered", "pending"),
      register_by: date,
      registered_on: date,
    },
    extra: `${reference("card_id")} AS "cardId",${reference("account_id")} AS "accountId",${reference("membership_id")} AS "membershipId"`,
  },
  inventory: {
    module: "inventory",
    label: "Inventory",
    table: "inventory_items",
    order: "lower(name)",
    fields: Object.fromEntries(Object.entries(limits).map(([k, max]) => [k, text(max, k === "name")])),
  },
};

export function reference(column = "id") {
  return `encode(sha256(convert_to(r.${column}::text,'UTF8')),'hex')`;
}

export function fieldName(column: string) {
  return column.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export function collection(path: string): Collection {
  check(Object.hasOwn(collections, path), 404, "not_found");
  return collections[path];
}

export function resources() {
  return Object.entries(collections);
}

// List each readable collection once. The agenda is another view of Schedule.
export function readablePaths(policy: Policy, access: ModuleAccess) {
  return [
    ...(policy.read === "none" ? [] : ["schedules"]),
    ...resources()
      .filter(([, spec]) => access[spec.module] !== "off")
      .map(([path]) => path),
  ];
}

export function collectionTitle(path: string) {
  const { label, module } = collection(path);
  const name = moduleInfo[module].label;
  return label === name ? label : name + " · " + label;
}
