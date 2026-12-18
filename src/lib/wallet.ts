import "server-only";
import { createWalletRecord } from "@/lib/wallet-creation";
import { randomUUID } from "node:crypto";
import { sqlClient as neon } from "@/lib/sql-client";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import { subscriptionValues, walletHistoryValues, WalletError, walletId, walletRevision, walletText, type SubscriptionInput } from "@/lib/wallet-format";

export type Subscription = {
  id: string; service: string; plan: string; account: string; amount: string | null;
  currency: string | null; billing_interval: number | null; billing_unit: string | null;
  auto_renew: boolean | null; date: string | null; payment_method: string; manage_url: string; notes: string;
  child_revision: number; revision: number; created_at: string; updated_at: string;
};
async function query<T>(source: string, parameters: unknown[] = []): Promise<T[]> {
  const connection = databaseConnection();
  if (!connection) throw new WalletError("storage-unavailable");
  try { return await neon(connection).query(source, parameters) as T[]; }
  catch { throw new WalletError("storage-unavailable"); }
}
const columns = "s.*, s.amount::text, s.date::text, s.created_at::text, s.updated_at::text";
const search = "($1='' OR strpos(lower(concat_ws(' ', service, plan, account)), lower($1))>0)";

export async function getSubscriptions(input: {q?:string;page?:number} = {}) {
  await requireSession("owner");
  const q = walletText(input.q, 200);
  const [count] = await query<{total:number}>(`SELECT count(*)::integer AS total FROM wallet_subscriptions WHERE ${search}`, [q]);
  const pages = Math.max(1, Math.ceil(count.total / 25));
  const page = Math.min(pages, Math.max(1, Number.isSafeInteger(input.page) ? input.page! : 1));
  const subscriptions = await query<Subscription>(`SELECT ${columns} FROM wallet_subscriptions s WHERE ${search} ORDER BY s.date NULLS LAST, lower(s.service), s.id LIMIT 25 OFFSET $2`, [q, (page - 1) * 25]);
  return { subscriptions, total: count.total, pages, page };
}
export async function getSubscription(id: string) {
  await requireSession("owner");
  const [record] = await query<Subscription>(`SELECT ${columns} FROM wallet_subscriptions s WHERE id=$1::uuid`, [walletId(id)]);
  if (!record) throw new WalletError("not-found");
  return record;
}
export async function saveSubscription(input: SubscriptionInput) {
  await requireSession("owner");
  const value = subscriptionValues(input);
  const values = [value.service, value.plan, value.account, value.amount, value.currency, value.interval, value.unit,
    value.auto_renew, value.date, value.payment_method, value.manage_url, value.notes];
  const rows = input.id
    ? await query<{id:string}>(`UPDATE wallet_subscriptions SET service=$1,plan=$2,account=$3,amount=$4::numeric,currency=$5,billing_interval=$6,billing_unit=$7,
        auto_renew=$8,date=$9::date,payment_method=$10,manage_url=$11,notes=$12,revision=revision+1,updated_at=now()
        WHERE id=$13::uuid AND revision=$14 RETURNING id`, [...values, walletId(input.id), walletRevision(input.revision)])
    : await createWalletRecord(query, "wallet_subscriptions", input, `INSERT INTO wallet_subscriptions(service,plan,account,amount,currency,billing_interval,billing_unit,auto_renew,date,payment_method,manage_url,notes,id)
        VALUES($1,$2,$3,$4::numeric,$5,$6,$7,$8,$9::date,$10,$11,$12,$13::uuid)`, [...values, randomUUID()]);
  if (!rows.length) throw new WalletError("conflict");
  return rows[0].id;
}
export async function deleteSubscription(input: SubscriptionInput) {
  await requireSession("owner");
  const rows = await query<{id:string}>("DELETE FROM wallet_subscriptions WHERE id=$1::uuid AND revision=$2 AND child_revision=$3 RETURNING id", [walletId(input.id), walletRevision(input.revision), walletRevision(input.child_revision)]);
  if (!rows.length) throw new WalletError("conflict");
}

export type SubscriptionHistory = {
  id: string; subscription_id: string; title: string; event_date: string | null;
  amount: string | null; currency: string | null; email_url: string; notes: string;
  revision: number; created_at: string; updated_at: string;
};
const historyColumns = "h.id, h.subscription_id, h.title, h.event_date::text, h.amount::text, h.currency, h.email_url, h.notes, h.revision, h.created_at::text, h.updated_at::text";
const historyOrder = "h.event_date DESC NULLS LAST, h.created_at DESC, h.id DESC";

export async function getSubscriptionHistoryPreviews(subscriptionIds: string[]) {
  await requireSession("owner");
  if (!Array.isArray(subscriptionIds) || subscriptionIds.length > 25) throw new WalletError("invalid-input");
  const ids = subscriptionIds.map(walletId);
  if (!ids.length) return [];
  return query<SubscriptionHistory>(`SELECT ${historyColumns} FROM (
    SELECT h.*, row_number() OVER (PARTITION BY h.subscription_id ORDER BY ${historyOrder}) AS position
    FROM wallet_subscription_history h WHERE h.subscription_id=ANY($1::uuid[])
  ) h WHERE h.position<=3 ORDER BY h.subscription_id, ${historyOrder}`, [ids]);
}
export async function getSubscriptionHistory(subscriptionId: string, requestedPage = 1) {
  await requireSession("owner");
  const id = walletId(subscriptionId);
  const subscription = await getSubscription(id);
  const [count] = await query<{total:number}>("SELECT count(*)::integer AS total FROM wallet_subscription_history WHERE subscription_id=$1::uuid", [id]);
  const pages = Math.max(1, Math.ceil(count.total / 20));
  const page = Math.min(pages, Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1));
  const records = await query<SubscriptionHistory>(`SELECT ${historyColumns} FROM wallet_subscription_history h WHERE h.subscription_id=$1::uuid ORDER BY ${historyOrder} LIMIT 20 OFFSET $2`, [id, (page-1)*20]);
  return {subscription, records, pages, page, total: count.total};
}
export async function getSubscriptionHistoryRecord(subscriptionId: string, id: string) {
  await requireSession("owner");
  const [record] = await query<SubscriptionHistory>(`SELECT ${historyColumns} FROM wallet_subscription_history h WHERE h.subscription_id=$1::uuid AND h.id=$2::uuid`, [walletId(subscriptionId), walletId(id)]);
  if (!record) throw new WalletError("not-found");
  return record;
}
export async function getSubscriptionHistoryPage(subscriptionId: string, id: string) {
  await requireSession("owner");
  const [record] = await query<{page:number}>(`SELECT ceil(position/20.0)::integer AS page FROM (
    SELECT h.id, row_number() OVER (ORDER BY ${historyOrder}) AS position
    FROM wallet_subscription_history h WHERE h.subscription_id=$1::uuid
  ) ranked WHERE id=$2::uuid`, [walletId(subscriptionId), walletId(id)]);
  if (!record) throw new WalletError("not-found");
  return record.page;
}
export async function saveSubscriptionHistory(input: SubscriptionInput) {
  await requireSession("owner");
  const subscriptionId = walletId(input.subscription_id);
  const value = walletHistoryValues(input);
  const values = [value.title, value.event_date, value.amount, value.currency, value.email_url, value.notes, subscriptionId];
  const rows = input.id
    ? await query<{id:string}>(`UPDATE wallet_subscription_history SET title=$1,event_date=$2::date,amount=$3::numeric,currency=$4,email_url=$5,notes=$6,revision=revision+1,updated_at=now()
        WHERE subscription_id=$7::uuid AND id=$8::uuid AND revision=$9 RETURNING id`, [...values, walletId(input.id), walletRevision(input.revision)])
    : await createWalletRecord(query, "wallet_subscription_history", input, `INSERT INTO wallet_subscription_history(title,event_date,amount,currency,email_url,notes,subscription_id,id)
        SELECT $1,$2::date,$3::numeric,$4,$5,$6,$7::uuid,$8::uuid WHERE EXISTS (SELECT 1 FROM wallet_subscriptions WHERE id=$7::uuid)`, [...values, randomUUID()]);
  if (!rows.length) throw new WalletError(input.id ? "conflict" : "not-found");
  return rows[0].id;
}
export async function deleteSubscriptionHistory(input: SubscriptionInput) {
  await requireSession("owner");
  const rows = await query<{id:string}>("DELETE FROM wallet_subscription_history WHERE subscription_id=$1::uuid AND id=$2::uuid AND revision=$3 RETURNING id", [walletId(input.subscription_id), walletId(input.id), walletRevision(input.revision)]);
  if (!rows.length) throw new WalletError("conflict");
}
