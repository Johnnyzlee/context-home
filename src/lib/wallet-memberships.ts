import "server-only";
import { randomUUID } from "node:crypto";
import { sqlClient as neon } from "@/lib/sql-client";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import { createWalletRecord } from "@/lib/wallet-creation";
import {
  WalletError,
  walletId,
  walletRevision,
  walletText,
  type SubscriptionInput,
} from "@/lib/wallet-format";
import { membershipCategories, membershipValues } from "@/lib/wallet-membership-format";

export type Membership = ReturnType<typeof membershipValues> & {
  id: string;
  revision: number;
  benefit_count: number;
};

async function query<T>(sql: string, values: unknown[]): Promise<T[]> {
  const connection = databaseConnection();
  if (!connection) throw new WalletError("storage-unavailable");
  try {
    return (await neon(connection).query(sql, values)) as T[];
  } catch {
    throw new WalletError("storage-unavailable");
  }
}

const columns = `m.id,m.name,m.category,m.member_number,m.tier,m.tier_ends_on::text,m.points::text,
  m.unit,m.checked_on::text,m.next_expiry::text,m.manage_url,m.notes,m.revision,
  (SELECT count(*)::int FROM wallet_card_benefits WHERE membership_id=m.id) AS benefit_count`;
const order = "lower(m.name),m.id";
const size = 25;

export async function getMembershipCategories() {
  await requireSession("owner");
  const rows = await query<{ category: string }>(
    "SELECT min(category) AS category FROM wallet_memberships WHERE category<>'' GROUP BY lower(category) ORDER BY lower(category)",
    [],
  );
  return rows.map((row) => row.category);
}

export async function getMemberships(q = "", requested = 1, category: string | string[] = []) {
  await requireSession("owner");
  const filters = [walletText(q, 200), membershipCategories(category)];
  const where = `($1='' OR strpos(lower(concat_ws(' ',m.name,m.member_number,m.tier,m.unit,m.category)),lower($1))>0)
    AND (cardinality($2::text[])=0 OR lower(m.category) IN (SELECT lower(value) FROM unnest($2::text[]) AS categories(value)))`;
  const [count] = await query<{ total: number }>(
    `SELECT count(*)::int AS total FROM wallet_memberships m WHERE ${where}`,
    filters,
  );
  const pages = Math.max(1, Math.ceil(count.total / size));
  const page = Number.isSafeInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1;
  const records = await query<Membership>(
    `SELECT ${columns} FROM wallet_memberships m WHERE ${where} ORDER BY ${order} LIMIT ${size} OFFSET $3`,
    [...filters, (page - 1) * size],
  );
  return { records, page, pages };
}

export async function getMembership(id: string) {
  await requireSession("owner");
  const [record] = await query<Membership>(
    `SELECT ${columns} FROM wallet_memberships m WHERE m.id=$1::uuid`,
    [walletId(id)],
  );
  if (!record) throw new WalletError("not-found");
  return record;
}

export async function getMembershipPage(id: string) {
  await requireSession("owner");
  const [row] = await query<{ page: number }>(
    `SELECT ceil(position/${size}.0)::int AS page FROM
    (SELECT id,row_number() OVER(ORDER BY ${order}) AS position FROM wallet_memberships m) ranked WHERE id=$1::uuid`,
    [walletId(id)],
  );
  if (!row) throw new WalletError("not-found");
  return row.page;
}

export async function saveMembership(input: SubscriptionInput) {
  await requireSession("owner");
  const fields = membershipValues(input);
  const keys = Object.keys(fields);
  const values = Object.values(fields);
  const params = keys.map((_, i) => "$" + (i + 1));
  const [saved] = input.id
    ? await query<{ id: string }>(
        `UPDATE wallet_memberships SET ${keys.map((key, i) => key + "=" + params[i]).join(",")},
        revision=revision+1,updated_at=now() WHERE id=$${keys.length + 1}::uuid AND revision=$${keys.length + 2} RETURNING id`,
        [...values, walletId(input.id), walletRevision(input.revision)],
      )
    : await createWalletRecord(
        query,
        "membership",
        input,
        `INSERT INTO wallet_memberships (${keys.join(",")},id) VALUES (${params.join(",")},$${keys.length + 1}::uuid)`,
        [...values, randomUUID()],
      );
  if (!saved) throw new WalletError("conflict");
  return saved.id;
}

export async function deleteMembership(input: SubscriptionInput) {
  await requireSession("owner");
  const [deleted] = await query<{ id: string }>(
    "DELETE FROM wallet_memberships WHERE id=$1::uuid AND revision=$2 RETURNING id",
    [walletId(input.id), walletRevision(input.revision)],
  );
  if (!deleted) throw new WalletError("conflict");
}
