import { billingCycleDates, hasBillingCycle, dueCycleDate } from "@/lib/wallet-billing-cycle";
import "server-only";
import { createWalletRecord } from "@/lib/wallet-creation";
import { randomUUID } from "node:crypto";
import { sqlClient as neon } from "@/lib/sql-client";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import {
  WalletError,
  walletId,
  walletRevision,
  walletText,
} from "@/lib/wallet-format";
import {
  billProgress,
  cardValues,
  billValues,
  benefitValues,
  repaymentValues,
  cardDate,
  type CardInput,
} from "@/lib/wallet-card-format";

import { billMonth, billMonthFromInput, billStatusLabels } from "@/lib/wallet-bill-view";
import { benefitAssociation, benefitWindowDays, isBenefitView, type BenefitView } from "@/lib/wallet-benefit-format";
import { dateKeyInHongKong } from "@/lib/calendar";

type Meta = {
  id: string;
  revision: number;
  created_at: string;
  updated_at: string;
};
export type WalletCard = Meta & ReturnType<typeof cardValues>;
export type CardBill = Meta &
  ReturnType<typeof billValues> & {
    card_id: string;
    card_name: string;
    card_revision: number;
    paid: string;
    repayment_count: number;
  };
export type CardBenefit = Meta &
  ReturnType<typeof benefitValues> & { card_id: string | null; card_name: string | null; account_id: string | null; account_name: string | null; membership_id: string | null; membership_name: string | null; provider_name: string };
export type CardRepayment = Meta & {
  bill_id: string;
  paid_on: string;
  amount: string;
  notes: string;
};
async function query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  const connection = databaseConnection();
  if (!connection) throw new WalletError("storage-unavailable");
  try {
    return (await neon(connection).query(sql, values)) as T[];
  } catch {
    throw new WalletError("storage-unavailable");
  }
}
const cardCols = "c.*,c.created_at::text,c.updated_at::text";
const billCols = `b.*,b.amount::text,b.due_on::text,b.period_starts_on::text,b.period_ends_on::text,b.issued_on::text,b.created_at::text,b.updated_at::text,c.name AS card_name,c.revision AS card_revision,
 coalesce((SELECT sum(r.amount) FROM wallet_card_repayments r WHERE r.bill_id=b.id),0)::text AS paid,
 (SELECT count(*)::integer FROM wallet_card_repayments r WHERE r.bill_id=b.id) AS repayment_count`;
const benefitCols =
  "o.*,o.starts_on::text,o.ends_on::text,o.register_by::text,o.registered_on::text,o.created_at::text,o.updated_at::text,c.name AS card_name,a.name AS account_name,m.name AS membership_name";
const repaymentCols =
  "r.*,r.amount::text,r.paid_on::text,r.created_at::text,r.updated_at::text";
function paging(total: number, requested = 1) {
  const pages = Math.max(1, Math.ceil(total / 20));
  return {
    total,
    pages,
    page: Math.min(
      pages,
      Math.max(1, Number.isSafeInteger(requested) ? requested : 1),
    ),
  };
}
function changed(rows: { id: string }[]) {
  if (!rows.length) throw new WalletError("conflict");
  return rows[0].id;
}
export async function getCards(input: { q?: string; page?: number } = {}) {
  await requireSession("owner");
  const q = walletText(input.q, 200);
  const where =
    "($1='' OR strpos(lower(concat_ws(' ',c.name,c.issuer,c.last_four)),lower($1))>0)";
  const [count] = await query<{ total: number }>(
    `SELECT count(*)::integer AS total FROM wallet_cards c WHERE ${where}`,
    [q],
  );
  const page = paging(count.total, input.page);
  const records = await query<WalletCard>(
    `SELECT ${cardCols} FROM wallet_cards c WHERE ${where} ORDER BY c.status,lower(c.name),c.id LIMIT 20 OFFSET $2`,
    [q, (page.page - 1) * 20],
  );
  return { ...page, records };
}
export async function getCard(id: string) {
  await requireSession("owner");
  const [card] = await query<WalletCard>(
    `SELECT ${cardCols} FROM wallet_cards c WHERE c.id=$1::uuid`,
    [walletId(id)],
  );
  if (!card) throw new WalletError("not-found");
  return card;
}
export async function saveCard(input: CardInput) {
  await requireSession("owner");
  const v = cardValues(input);
  const cycleKeys = ["period_start_day", "period_end_day", "period_end_month_offset", "statement_month_offset"];
  const legacyEdit = input.id && cycleKeys.every(key => input[key] === undefined);
  const columns = Object.keys(v).filter(key => (!legacyEdit || !cycleKeys.includes(key)) && !(input.id && input.due_month_offset === undefined && key === "due_month_offset"));
  const values: unknown[] = columns.map(key => v[key as keyof typeof v]);
  const id = input.id ? walletId(input.id) : randomUUID();
  const idParam = values.push(id);
  if (!input.id)
    return changed(
      await createWalletRecord(query, "card", input,
        `INSERT INTO wallet_cards(${columns.join(",")},id) VALUES(${columns.map((_, i) => `$${i + 1}`).join(",")},$${idParam}::uuid)`,
        values,
      ),
    );
  const revisionParam = values.push(walletRevision(input.revision));
  // Once bills exist, switching away from a credit card would hide its obligations.
  return changed(
    await query<{ id: string }>(
      `UPDATE wallet_cards c SET ${columns.map((k, i) => `${k}=$${i + 1}`).join(",")},revision=revision+1,updated_at=now() WHERE c.id=$${idParam}::uuid AND c.revision=$${revisionParam} AND ($4 IN ('credit','credit_account') OR NOT EXISTS(SELECT 1 FROM wallet_card_bills b WHERE b.card_id=c.id)) RETURNING c.id`,
      values,
    ),
  );
}
export async function deleteCard(input: CardInput) {
  await requireSession("owner");
  return changed(
    await query<{ id: string }>(
      "DELETE FROM wallet_cards WHERE id=$1::uuid AND revision=$2 RETURNING id",
      [walletId(input.id), walletRevision(input.revision)],
    ),
  );
}
export async function getCardBills(
  input: { cardId?: string; page?: number; pending?: boolean; paid?: boolean; cardIds?: string[]; months?: string[]; statuses?: string[]; status?: string; today?: string } = {},
) {
  await requireSession("owner");
  const selectedCards = input.cardIds ?? [], selectedMonths = input.months ?? [];
  if (selectedCards.length > 500 || selectedMonths.length > 1200) throw new WalletError("invalid-input");
  // Keep old single-status callers and saved URLs compatible.
  const statuses = [...new Set(input.statuses ?? (input.status && input.status !== "all" ? [input.status] : []))];
  if (statuses.length > 3 || statuses.some(status => !Object.hasOwn(billStatusLabels, status))) throw new WalletError("invalid-input");
  const today = cardDate(input.today ?? dateKeyInHongKong(new Date()), true);
  const values = [input.cardId ? walletId(input.cardId) : null, input.pending === true, input.paid === true,
    selectedCards.map(walletId), selectedMonths.map(billMonth), statuses, today];
  const totalPaid = "coalesce((SELECT sum(r.amount) FROM wallet_card_repayments r WHERE r.bill_id=b.id),0)";
  const statusSql = `CASE WHEN b.amount IS NOT NULL AND b.amount <= ${totalPaid} THEN 'paid' WHEN b.due_on <= $7::date THEN 'automatic' ELSE 'pending' END`;
  const where = `($1::uuid IS NULL OR b.card_id=$1::uuid)
    AND (NOT $2::boolean OR b.amount IS NULL OR b.amount > ${totalPaid})
    AND (NOT $3::boolean OR b.amount <= ${totalPaid})
    AND (cardinality($4::uuid[])=0 OR b.card_id=ANY($4::uuid[]))
    AND (cardinality($5::text[])=0 OR b.bill_month=ANY($5::text[]))
    AND (cardinality($6::text[])=0 OR (${statusSql})=ANY($6::text[]))`;
  const from = "FROM wallet_card_bills b JOIN wallet_cards c ON c.id=b.card_id";
  const [count] = await query<{ total: number }>(
    `SELECT count(*)::integer AS total ${from} WHERE ${where}`,
    values,
  );
  const page = paging(count.total, input.page);
  const order = input.pending
    ? "b.due_on ASC NULLS LAST,b.bill_month DESC,b.id"
    : "b.bill_month DESC,b.due_on DESC NULLS LAST,b.id";
  const records = await query<CardBill>(
    `SELECT ${billCols} ${from} WHERE ${where} ORDER BY ${order} LIMIT 20 OFFSET $8`,
    [...values, (page.page - 1) * 20],
  );
  return { ...page, records };
}
export async function getCardBill(cardId: string, id: string) {
  await requireSession("owner");
  const [bill] = await query<CardBill>(
    `SELECT ${billCols} FROM wallet_card_bills b JOIN wallet_cards c ON c.id=b.card_id WHERE b.card_id=$1::uuid AND b.id=$2::uuid`,
    [walletId(cardId), walletId(id)],
  );
  if (!bill) throw new WalletError("not-found");
  return bill;
}
// One bounded read of the selected month, including paid and unknown bills.
// Omitted month preserves the legacy pending read for older callers.
export async function getCardBillSummaries(cardIds: string[], month?: string) {
  await requireSession("owner");
  if (!Array.isArray(cardIds) || cardIds.length > 20)
    throw new WalletError("invalid-input");
  const ids = [...new Set(cardIds.map(walletId))];
  if (!ids.length) return [];
  return query<CardBill & { summary_total: number }>(
    `WITH bills AS (
      SELECT b.id,b.card_id,b.bill_month,b.currency,b.notes,b.revision,
        b.amount::text,b.due_on::text,b.period_starts_on::text,b.period_ends_on::text,b.issued_on::text,b.created_at::text,b.updated_at::text,
        c.name AS card_name,c.revision AS card_revision,
        coalesce((SELECT sum(r.amount) FROM wallet_card_repayments r WHERE r.bill_id=b.id),0)::text AS paid,
        (SELECT count(*)::integer FROM wallet_card_repayments r WHERE r.bill_id=b.id) AS repayment_count
      FROM wallet_card_bills b
      JOIN wallet_cards c ON c.id=b.card_id WHERE b.card_id=ANY($1::uuid[])
    ), ranked AS (
      SELECT *, count(*) OVER (PARTITION BY card_id)::integer AS summary_total,
        row_number() OVER (PARTITION BY card_id ORDER BY
          due_on ASC NULLS LAST,bill_month DESC,id) AS position
      FROM bills WHERE ($2::text IS NOT NULL AND bill_month=$2) OR ($2::text IS NULL AND (amount IS NULL OR amount::numeric>paid::numeric))
    ) SELECT * FROM ranked WHERE position<=3 ORDER BY card_id,position`,
    [ids, month ? billMonth(month) : null],
  );
}
export async function getCardBillFilterOptions() {
  await requireSession("owner");
  const [cards, months] = await Promise.all([
    query<{ id: string; name: string }>("SELECT id,name FROM wallet_cards ORDER BY lower(name),id"),
    query<{ month: string }>("SELECT DISTINCT bill_month AS month FROM wallet_card_bills ORDER BY month DESC"),
  ]);
  return { cards, months: months.map(row => row.month) };
}
// All child writes advance their parent's revision in the same statement. Stale
// editors cannot overwrite changes made through a different bill/benefit form.
async function mutateChild(
  table: "wallet_card_bills" | "wallet_card_benefits",
  input: CardInput,
  fields: Record<string, unknown>,
  deleting = false,
) {
  const cardId = walletId(input.card_id),
    parentRevision = walletRevision(input.card_revision);
  const id = input.id ? walletId(input.id) : randomUUID();
  const revision = input.id ? walletRevision(input.revision) : null;
  const values: unknown[] = [cardId, parentRevision, id, revision];
  const columns = Object.keys(fields);
  values.push(...Object.values(fields));
  const match = input.id
    ? `EXISTS(SELECT 1 FROM ${table} t WHERE t.card_id=c.id AND t.id=$3::uuid AND t.revision=$4)`
    : "$4::integer IS NULL";
  let guard = "";
  if (table === "wallet_card_bills") {
    guard = " AND c.card_type IN ('credit','credit_account')";
    if (!deleting && input.id) {
      const currencyParam = columns.indexOf("currency") + 5;
      guard += ` AND EXISTS(SELECT 1 FROM wallet_card_bills b WHERE b.id=$3::uuid AND (b.currency IS NOT DISTINCT FROM $${currencyParam}::text OR NOT EXISTS(SELECT 1 FROM wallet_card_repayments r WHERE r.bill_id=b.id)))`;
    }
  }
  const parent = `WITH parent AS (UPDATE wallet_cards c SET revision=revision+1,updated_at=now() WHERE c.id=$1::uuid AND c.revision=$2 AND ${match}${guard} RETURNING c.id)`;
  const sql = deleting
    ? `${parent} DELETE FROM ${table} t USING parent p WHERE t.card_id=p.id AND t.id=$3::uuid AND t.revision=$4 RETURNING t.id`
    : input.id
      ? `${parent} UPDATE ${table} t SET ${columns.map((k, i) => `${k}=$${i + 5}`).join(",")},revision=t.revision+1,updated_at=now() FROM parent p WHERE t.card_id=p.id AND t.id=$3::uuid AND t.revision=$4 RETURNING t.id`
      : `${parent} INSERT INTO ${table}(id,card_id,${columns.join(",")}) SELECT $3::uuid,p.id,${columns.map((_, i) => `$${i + 5}`).join(",")} FROM parent p`;
  return changed(input.id || deleting ? await query<{ id: string }>(sql, values)
    : await createWalletRecord(query, table, input, sql, values));
}
export async function saveCardBill(input: CardInput) {
  await requireSession("owner");
  if (input.date_mode && !["manual", "cycle"].includes(input.date_mode)) throw new WalletError("invalid-input");
  let values = input;
  const card = input.date_mode === "cycle" || input.due_date_mode === "cycle" ? await getCard(walletId(input.card_id)) : undefined;
  if (input.date_mode === "cycle" && card) {
    if (!hasBillingCycle(card)) throw new WalletError("invalid-input");
    values = { ...input, ...billingCycleDates(billMonthFromInput(input), card) };
  }
  if (input.due_date_mode && !["manual", "cycle"].includes(input.due_date_mode)) throw new WalletError("invalid-input");
  if (input.due_date_mode === "cycle" && card) {
    values = { ...values, due_on: dueCycleDate(billMonthFromInput(input), card) };
  }
  return mutateChild("wallet_card_bills", input, billValues(values));
}
export async function deleteCardBill(input: CardInput) {
  await requireSession("owner");
  walletId(input.id);
  walletRevision(input.revision);
  return mutateChild("wallet_card_bills", input, {}, true);
}
// Fixed predicates shared by the summary, paginated list and row badges.
// The action views span all matching accounts, independent of the validity tabs.
const notEnded = "(o.ends_on IS NULL OR o.ends_on >= $2::date)";
const activeOffer = `${notEnded} AND (o.starts_on IS NULL OR o.starts_on <= $2::date)`;
const benefitPredicates: Record<BenefitView, string> = {
  active: activeOffer,
  permanent: `${notEnded} AND o.validity = 'permanent'`,
  limited: `${notEnded} AND o.validity = 'limited'`,
  ended: "o.ends_on < $2::date",
  all: "TRUE",
  expiring: `o.ends_on BETWEEN $2::date AND $2::date + ${benefitWindowDays}`,
  registration: `${notEnded} AND (o.register_by IS NULL OR o.register_by >= $2::date)
    AND (o.registration = 'pending' OR (o.registration = '' AND o.register_by IS NOT NULL))`,
  ready: `${activeOffer} AND o.registration IN ('registered', 'unnecessary')
    AND (o.registered_on IS NULL OR o.registered_on <= $2::date)`,
};

export async function getCardBenefits(input: {
  cardId?: string;
  accountId?: string;
  membershipId?: string;
  associations?: string[];
  q?: string;
  page?: number;
  filter?: string;
  today: string;
}) {
  await requireSession("owner");
  const filter = input.filter ?? "active";
  if (!isBenefitView(filter))
    throw new WalletError("invalid-input");
  const associations = input.associations ?? [];
  if (associations.length > 500) throw new WalletError("invalid-input");
  const cards = input.cardId ? [walletId(input.cardId)] : [];
  const accounts = input.accountId ? [walletId(input.accountId)] : [];
  const memberships = input.membershipId ? [walletId(input.membershipId)] : [];
  for (const value of associations) {
    const link = benefitAssociation(value);
    if (link.card_id) cards.push(link.card_id);
    if (link.account_id) accounts.push(link.account_id);
    if (link.membership_id) memberships.push(link.membership_id);
  }
  const values = [cards, cardDate(input.today, true), accounts, walletText(input.q,200), memberships];
  const scope = `FROM wallet_card_benefits o
    LEFT JOIN wallet_cards c ON c.id=o.card_id
    LEFT JOIN wallet_accounts a ON a.id=o.account_id
    LEFT JOIN wallet_memberships m ON m.id=o.membership_id
    WHERE (cardinality($1::uuid[]) + cardinality($3::uuid[]) + cardinality($5::uuid[]) = 0
      OR o.card_id=ANY($1::uuid[]) OR o.account_id=ANY($3::uuid[]) OR o.membership_id=ANY($5::uuid[]))
    AND ($4='' OR strpos(lower(concat_ws(' ',o.title,o.provider_name,c.name,a.name,m.name)),lower($4))>0)`;
  const totals = Object.entries(benefitPredicates).map(([key, predicate]) =>
    `count(*) FILTER (WHERE ${predicate})::integer AS "${key}"`);
  const [counts] = await query<Record<BenefitView, number>>(
    `SELECT ${totals.join(", ")} ${scope}`, values,
  );
  const page = paging(counts[filter], input.page);
  // Keep the original All ordering in sync with the post-save page locator.
  const order = filter === "expiring" ? "o.ends_on"
    : filter === "registration" ? "o.register_by ASC NULLS LAST, o.ends_on ASC NULLS LAST"
    : "coalesce(o.ends_on<$2::date,false) ASC, LEAST(CASE WHEN o.registration='pending' THEN o.register_by END,o.ends_on) ASC NULLS LAST";
  const records = await query<CardBenefit & { ready: boolean; expiring: boolean; registration_due: boolean }>(
    `SELECT ${benefitCols}, (${benefitPredicates.ready}) AS ready,
      coalesce((${benefitPredicates.expiring}),false) AS expiring,
      (${benefitPredicates.registration}) AS registration_due
    ${scope} AND (${benefitPredicates[filter]})
    ORDER BY ${order}, lower(o.title), o.id LIMIT 20 OFFSET $6`,
    [...values, (page.page - 1) * 20],
  );
  return { ...page, records, counts };
}
export async function getCardBenefit(cardId: string, id: string) {
  await requireSession("owner");
  const [record] = await query<CardBenefit>(
    `SELECT ${benefitCols} FROM wallet_card_benefits o LEFT JOIN wallet_cards c ON c.id=o.card_id LEFT JOIN wallet_accounts a ON a.id=o.account_id LEFT JOIN wallet_memberships m ON m.id=o.membership_id WHERE o.card_id=$1::uuid AND o.id=$2::uuid`,
    [walletId(cardId), walletId(id)],
  );
  if (!record) throw new WalletError("not-found");
  return record;
}
export async function saveCardBenefit(input: CardInput) {
  await requireSession("owner");
  return mutateChild("wallet_card_benefits", input, benefitValues(input));
}
export async function deleteCardBenefit(input: CardInput) {
  await requireSession("owner");
  walletId(input.id);
  walletRevision(input.revision);
  return mutateChild("wallet_card_benefits", input, {}, true);
}
export async function getCardRepayments(
  cardId: string,
  billId: string,
  requestedPage = 1,
) {
  await requireSession("owner");
  const bill = await getCardBill(cardId, billId);
  const page = paging(bill.repayment_count, requestedPage);
  const records = await query<CardRepayment>(
    `SELECT ${repaymentCols} FROM wallet_card_repayments r WHERE r.bill_id=$1::uuid ORDER BY r.paid_on DESC,r.created_at DESC,r.id DESC LIMIT 20 OFFSET $2`,
    [billId, (page.page - 1) * 20],
  );
  return { ...page, bill, records };
}
export async function getCardRepayment(
  cardId: string,
  billId: string,
  id: string,
) {
  await requireSession("owner");
  const [record] = await query<CardRepayment>(
    `SELECT ${repaymentCols} FROM wallet_card_repayments r JOIN wallet_card_bills b ON b.id=r.bill_id WHERE b.card_id=$1::uuid AND r.bill_id=$2::uuid AND r.id=$3::uuid`,
    [walletId(cardId), walletId(billId), walletId(id)],
  );
  if (!record) throw new WalletError("not-found");
  return record;
}
async function mutateRepayment(input: CardInput, deleting = false) {
  const v = deleting ? null : repaymentValues(input);
  const id = input.id ? walletId(input.id) : randomUUID();
  const values: unknown[] = [
    walletId(input.card_id),
    walletRevision(input.card_revision),
    walletId(input.bill_id),
    walletRevision(input.bill_revision),
    id,
    input.id ? walletRevision(input.revision) : null,
  ];
  if (v) values.push(v.paid_on, v.amount, v.currency, v.notes);
  const recordGuard = input.id
    ? "EXISTS(SELECT 1 FROM wallet_card_repayments r WHERE r.bill_id=b.id AND r.id=$5::uuid AND r.revision=$6)"
    : "$6::integer IS NULL";
  const ctes = `WITH parent AS (UPDATE wallet_cards c SET revision=revision+1,updated_at=now() WHERE c.id=$1::uuid AND c.revision=$2 AND EXISTS(SELECT 1 FROM wallet_card_bills b WHERE b.card_id=c.id AND b.id=$3::uuid AND b.revision=$4 AND ${recordGuard}${v ? " AND b.currency=$9" : ""}) RETURNING c.id), bill AS (UPDATE wallet_card_bills b SET revision=b.revision+1,updated_at=now() FROM parent p WHERE b.card_id=p.id AND b.id=$3::uuid AND b.revision=$4 RETURNING b.id)`;
  const sql = deleting
    ? `${ctes} DELETE FROM wallet_card_repayments r USING bill b WHERE r.bill_id=b.id AND r.id=$5::uuid AND r.revision=$6 RETURNING r.id`
    : input.id
      ? `${ctes} UPDATE wallet_card_repayments r SET paid_on=$7::date,amount=$8::numeric,notes=$10,revision=r.revision+1,updated_at=now() FROM bill b WHERE r.bill_id=b.id AND r.id=$5::uuid AND r.revision=$6 RETURNING r.id`
      : `${ctes} INSERT INTO wallet_card_repayments(id,bill_id,paid_on,amount,notes) SELECT $5::uuid,b.id,$7::date,$8::numeric,$10 FROM bill b`;
  return changed(input.id || deleting ? await query<{ id: string }>(sql, values)
    : await createWalletRecord(query, "repayment", input, sql, values));
}
export async function saveCardRepayment(input: CardInput) {
  await requireSession("owner");
  return mutateRepayment(input);
}
export async function markCardBillPaid(input: CardInput) {
  await requireSession("owner");
  const cardId = walletId(input.card_id), billId = walletId(input.bill_id);
  const cardRevision = walletRevision(input.card_revision);
  const billRevision = walletRevision(input.bill_revision);
  const bill = await getCardBill(cardId, billId);
  if (bill.card_revision !== cardRevision || bill.revision !== billRevision)
    throw new WalletError("conflict");
  const today = dateKeyInHongKong(new Date());
  const progress = billProgress(bill, today);
  if (!bill.currency || progress.remaining === null || progress.settled)
    throw new WalletError("invalid-input");
  // Construct only server-derived payment fields. The atomic parent/bill guards
  // reject intervening writes and duplicate submissions before inserting anything.
  return mutateRepayment({
    card_id: cardId, card_revision: String(cardRevision),
    bill_id: billId, bill_revision: String(billRevision),
    paid_on: today, amount: progress.remaining, currency: bill.currency,
    notes: "Marked as paid.",
  });
}
export async function deleteCardRepayment(input: CardInput) {
  await requireSession("owner");
  walletId(input.id);
  walletRevision(input.revision);
  return mutateRepayment(input, true);
}
export async function getCardRecordPage(
  cardId: string,
  kind: "benefit" | "repayment",
  id: string,
  today: string,
  billId?: string,
) {
  await requireSession("owner");
  let rows: { page: number }[];
  if (kind === "benefit")
    rows = await query<{ page: number }>(
      `SELECT ceil(position/20.0)::integer AS page FROM (SELECT o.id,row_number() OVER(ORDER BY coalesce(o.ends_on<$3::date,false) ASC,LEAST(CASE WHEN o.registration='pending' THEN o.register_by END,o.ends_on) ASC NULLS LAST,lower(o.title),o.id) AS position FROM wallet_card_benefits o WHERE o.card_id=$1::uuid) ranked WHERE id=$2::uuid`,
      [walletId(cardId), walletId(id), cardDate(today, true)],
    );
  else if (kind === "repayment")
    rows = await query<{ page: number }>(
      `SELECT ceil(position/20.0)::integer AS page FROM (SELECT r.id,row_number() OVER(ORDER BY r.paid_on DESC,r.created_at DESC,r.id DESC) AS position FROM wallet_card_repayments r JOIN wallet_card_bills b ON b.id=r.bill_id WHERE b.card_id=$1::uuid AND b.id=$3::uuid) ranked WHERE id=$2::uuid`,
      [walletId(cardId), walletId(id), walletId(billId!)],
    );
  else throw new WalletError("invalid-input");
  if (!rows.length) throw new WalletError("not-found");
  return rows[0].page;
}
