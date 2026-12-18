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
  type SubscriptionInput,
} from "@/lib/wallet-format";
import {
  accountValues,
  topupValues,
  type AccountRecordType,
} from "@/lib/wallet-account-format";

export type WalletAccount = {
  id: string;
  name: string;
  account_number: string;
  balance: string | null;
  currency: string | null;
  balance_checked_on: string | null;
  access_type: string;
  access_value: string;
  notes: string;
  child_revision: number; revision: number;
  created_at: string;
  updated_at: string;
};
export type AccountTopup = {
  id: string;
  account_id: string;
  record_type: AccountRecordType;
  description: string;
  event_date: string;
  amount: string | null;
  currency: string | null;
  credited: string | null;
  balance_after: string | null;
  payment_method: string;
  receipt_url: string;
  notes: string;
  revision: number;
  created_at: string;
  updated_at: string;
};
async function query<T>(
  source: string,
  parameters: unknown[] = [],
): Promise<T[]> {
  const connection = databaseConnection();
  if (!connection) throw new WalletError("storage-unavailable");
  try {
    return (await neon(connection).query(source, parameters)) as T[];
  } catch {
    throw new WalletError("storage-unavailable");
  }
}
const accountColumns =
  "a.*, a.balance::text, a.balance_checked_on::text, a.created_at::text, a.updated_at::text";
const topupColumns =
  "t.id,t.account_id,t.record_type,t.description,t.event_date::text,t.amount::text,t.currency,t.credited::text,t.balance_after::text,t.payment_method,t.receipt_url,t.notes,t.revision,t.created_at::text,t.updated_at::text";
const topupOrder = "t.event_date DESC,t.created_at DESC,t.id DESC";
const search =
  "($1='' OR strpos(lower(concat_ws(' ',name,account_number)),lower($1))>0)";
function paging(total: number, requested = 1, size = 25) {
  const pages = Math.max(1, Math.ceil(total / size));
  return {
    total,
    pages,
    page: Math.min(
      pages,
      Math.max(1, Number.isSafeInteger(requested) ? requested : 1),
    ),
  };
}
export async function getAccounts(input: { q?: string; page?: number } = {}) {
  await requireSession("owner");
  const q = walletText(input.q, 200);
  const [count] = await query<{ total: number }>(
    `SELECT count(*)::integer AS total FROM wallet_accounts WHERE ${search}`,
    [q],
  );
  const page = paging(count.total, input.page);
  const accounts = await query<WalletAccount>(
    `SELECT ${accountColumns} FROM wallet_accounts a WHERE ${search} ORDER BY lower(a.name),a.id LIMIT 25 OFFSET $2`,
    [q, (page.page - 1) * 25],
  );
  return { ...page, accounts };
}
export async function getAccount(id: string) {
  await requireSession("owner");
  const [record] = await query<WalletAccount>(
    `SELECT ${accountColumns} FROM wallet_accounts a WHERE id=$1::uuid`,
    [walletId(id)],
  );
  if (!record) throw new WalletError("not-found");
  return record;
}
export async function saveAccount(input: SubscriptionInput) {
  await requireSession("owner");
  const v = accountValues(input);
  const values = [
    v.name,
    v.account_number,
    v.balance,
    v.currency,
    v.balance_checked_on,
    v.access_type,
    v.access_value,
    v.notes,
  ];
  const rows = input.id
    ? await query<{ id: string }>(
        `UPDATE wallet_accounts SET name=$1,account_number=$2,balance=$3::numeric,currency=$4,balance_checked_on=$5::date,access_type=$6,access_value=$7,notes=$8,revision=revision+1,updated_at=now() WHERE id=$9::uuid AND revision=$10 RETURNING id`,
        [...values, walletId(input.id), walletRevision(input.revision)],
      )
    : await createWalletRecord(query, "account", input,
        `INSERT INTO wallet_accounts(name,account_number,balance,currency,balance_checked_on,access_type,access_value,notes,id) VALUES($1,$2,$3::numeric,$4,$5::date,$6,$7,$8,$9::uuid)`,
        [...values, randomUUID()],
      );
  if (!rows.length) throw new WalletError("conflict");
  return rows[0].id;
}
export async function deleteAccount(input: SubscriptionInput) {
  await requireSession("owner");
  const rows = await query(
    "DELETE FROM wallet_accounts WHERE id=$1::uuid AND revision=$2 AND child_revision=$3 RETURNING id",
    [walletId(input.id), walletRevision(input.revision), walletRevision(input.child_revision)],
  );
  if (!rows.length) throw new WalletError("conflict");
}
export async function getTopupPreviews(accountIds: string[]) {
  await requireSession("owner");
  if (!Array.isArray(accountIds) || accountIds.length > 25)
    throw new WalletError("invalid-input");
  const ids = accountIds.map(walletId);
  if (!ids.length) return [];
  return query<AccountTopup>(
    `SELECT ${topupColumns} FROM (SELECT t.*,row_number() OVER(PARTITION BY t.account_id ORDER BY ${topupOrder}) AS position FROM wallet_account_topups t WHERE t.account_id=ANY($1::uuid[])) t WHERE t.position<=3 ORDER BY t.account_id,${topupOrder}`,
    [ids],
  );
}
export async function getTopups(accountId: string, requestedPage = 1) {
  await requireSession("owner");
  const id = walletId(accountId);
  const account = await getAccount(id);
  const [count] = await query<{ total: number }>(
    "SELECT count(*)::integer AS total FROM wallet_account_topups WHERE account_id=$1::uuid",
    [id],
  );
  const page = paging(count.total, requestedPage, 20);
  const records = await query<AccountTopup>(
    `SELECT ${topupColumns} FROM wallet_account_topups t WHERE t.account_id=$1::uuid ORDER BY ${topupOrder} LIMIT 20 OFFSET $2`,
    [id, (page.page - 1) * 20],
  );
  return { ...page, records, account };
}
export async function getTopup(accountId: string, id: string) {
  await requireSession("owner");
  const [record] = await query<AccountTopup>(
    `SELECT ${topupColumns} FROM wallet_account_topups t WHERE t.account_id=$1::uuid AND t.id=$2::uuid`,
    [walletId(accountId), walletId(id)],
  );
  if (!record) throw new WalletError("not-found");
  return record;
}
export async function getTopupPage(accountId: string, id: string) {
  await requireSession("owner");
  const [record] = await query<{ page: number }>(
    `SELECT ceil(position/20.0)::integer AS page FROM (SELECT t.id,row_number() OVER(ORDER BY ${topupOrder}) AS position FROM wallet_account_topups t WHERE t.account_id=$1::uuid) ranked WHERE id=$2::uuid`,
    [walletId(accountId), walletId(id)],
  );
  if (!record) throw new WalletError("not-found");
  return record.page;
}
export async function saveTopup(input: SubscriptionInput) {
  await requireSession("owner");
  const parent = walletId(input.account_id),
    v = topupValues(input);
  const updateBalance =
    !input.id && v.balance_after !== null && input.update_balance === "yes";
  if (input.update_balance && input.update_balance !== "yes")
    throw new WalletError("invalid-input");
  const values = [
    v.event_date,
    v.amount,
    v.currency,
    v.credited,
    v.balance_after,
    v.payment_method,
    v.receipt_url,
    v.notes,
    parent,
    v.record_type,
    v.description,
  ];
  let rows: { id: string }[];
  if (input.id) {
    rows = await query(
      `UPDATE wallet_account_topups SET event_date=$1::date,amount=$2::numeric,currency=$3,credited=$4::numeric,balance_after=$5::numeric,payment_method=$6,receipt_url=$7,notes=$8,record_type=$10,description=$11,revision=revision+1,updated_at=now() WHERE account_id=$9::uuid AND id=$12::uuid AND revision=$13 RETURNING id`,
      [...values, walletId(input.id), walletRevision(input.revision)],
    );
  } else {
    // A single statement commits both writes or neither. The revision, currency
    // and date conditions prevent an old form/old record replacing a newer balance.
    const source = !updateBalance
      ? "SELECT id FROM wallet_accounts WHERE id=$9::uuid"
      : `UPDATE wallet_accounts SET balance=$5::numeric,currency=$3,balance_checked_on=$1::date,revision=revision+1,updated_at=now() WHERE id=$9::uuid AND revision=$13 AND (currency IS NULL OR currency=$3) AND (balance_checked_on IS NULL OR balance_checked_on<=$1::date) RETURNING id`;
    rows = await createWalletRecord(query, "account-record", input,
      `WITH parent AS (${source}) INSERT INTO wallet_account_topups(event_date,amount,currency,credited,balance_after,payment_method,receipt_url,notes,account_id,id,record_type,description) SELECT $1::date,$2::numeric,$3,$4::numeric,$5::numeric,$6,$7,$8,parent.id,$12::uuid,$10,$11 FROM parent`,
      [
        ...values,
        randomUUID(),
        ...(!updateBalance ? [] : [walletRevision(input.account_revision)]),
      ],
    );
  }
  if (!rows.length)
    throw new WalletError(input.id || updateBalance ? "conflict" : "not-found");
  return rows[0].id;
}
export async function deleteTopup(input: SubscriptionInput) {
  await requireSession("owner");
  const rows = await query(
    "DELETE FROM wallet_account_topups WHERE account_id=$1::uuid AND id=$2::uuid AND revision=$3 RETURNING id",
    [
      walletId(input.account_id),
      walletId(input.id),
      walletRevision(input.revision),
    ],
  );
  if (!rows.length) throw new WalletError("conflict");
}
