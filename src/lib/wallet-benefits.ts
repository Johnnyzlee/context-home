import "server-only";
import { createWalletRecord } from "@/lib/wallet-creation";
import { randomUUID } from "node:crypto";
import { sqlClient as neon } from "@/lib/sql-client";
import { requireSession } from "@/lib/auth-server";
import { databaseConnection } from "@/lib/database-config";
import { WalletError, walletId, walletRevision } from "@/lib/wallet-format";
import { cardDate, type CardInput } from "@/lib/wallet-card-format";
import { walletBenefitValues } from "@/lib/wallet-benefit-format";
import type { CardBenefit } from "@/lib/wallet-cards";

async function query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  const connection = databaseConnection();
  if (!connection) throw new WalletError("storage-unavailable");
  try { return await neon(connection).query(sql, values) as T[]; }
  catch { throw new WalletError("storage-unavailable"); }
}
function changed(rows: { id: string }[]) {
  if (!rows.length) throw new WalletError("conflict");
  return rows[0].id;
}
export async function getBenefit(id: string) {
  await requireSession("owner");
  const [record] = await query<CardBenefit>(`SELECT o.*,o.starts_on::text,o.ends_on::text,o.register_by::text,o.registered_on::text,o.created_at::text,o.updated_at::text,c.name AS card_name,a.name AS account_name,m.name AS membership_name
    FROM wallet_card_benefits o LEFT JOIN wallet_cards c ON c.id=o.card_id LEFT JOIN wallet_accounts a ON a.id=o.account_id LEFT JOIN wallet_memberships m ON m.id=o.membership_id WHERE o.id=$1::uuid`,[walletId(id)]);
  if (!record) throw new WalletError("not-found");
  return record;
}
export async function getBenefitAccounts() {
  await requireSession("owner");
  const [cards, accounts, memberships] = await Promise.all([
    query<{id:string;name:string}>("SELECT id,name FROM wallet_cards ORDER BY lower(name),id"),
    query<{id:string;name:string}>("SELECT id,name FROM wallet_accounts ORDER BY lower(name),id"),
    query<{id:string;name:string}>(`SELECT id, name || CASE WHEN member_number='' THEN '' ELSE ' · …' || right(member_number,4) END AS name
      FROM wallet_memberships ORDER BY lower(name),id`),
  ]);
  return { cards, accounts, memberships };
}
export async function saveBenefit(input: CardInput) {
  await requireSession("owner");
  const fields = walletBenefitValues(input), columns = Object.keys(fields);
  const values: unknown[] = Object.values(fields);
  const idParam = values.push(input.id ? walletId(input.id) : randomUUID());
  const revisionParam = values.push(input.id ? walletRevision(input.revision) : null);
  const cardParam = columns.indexOf("card_id") + 1, accountParam = columns.indexOf("account_id") + 1;
  const membershipParam = columns.indexOf("membership_id") + 1;
  // Validate optional associations within the write; a missing/deleted account cannot be silently linked.
  const associationGuard = `($${cardParam}::uuid IS NULL OR EXISTS(SELECT 1 FROM wallet_cards WHERE id=$${cardParam}::uuid)) AND ($${accountParam}::uuid IS NULL OR EXISTS(SELECT 1 FROM wallet_accounts WHERE id=$${accountParam}::uuid)) AND ($${membershipParam}::uuid IS NULL OR EXISTS(SELECT 1 FROM wallet_memberships WHERE id=$${membershipParam}::uuid))`;
  return changed(input.id
    ? await query<{id:string}>(`UPDATE wallet_card_benefits SET ${columns.map((key,i)=>`${key}=$${i+1}`).join(",")},revision=revision+1,updated_at=now() WHERE id=$${idParam}::uuid AND revision=$${revisionParam} AND ${associationGuard} RETURNING id`,values)
    : await createWalletRecord(query, "benefit", input, `INSERT INTO wallet_card_benefits(${columns.join(",")},id) SELECT ${columns.map((_,i)=>`$${i+1}`).join(",")},$${idParam}::uuid WHERE $${revisionParam}::integer IS NULL AND ${associationGuard}`,values));
}
export async function deleteBenefit(input: CardInput) {
  await requireSession("owner");
  return changed(await query<{id:string}>("DELETE FROM wallet_card_benefits WHERE id=$1::uuid AND revision=$2 RETURNING id",[walletId(input.id),walletRevision(input.revision)]));
}
export async function getBenefitPage(id: string, today: string) {
  await requireSession("owner");
  const [row] = await query<{page:number}>(`SELECT ceil(position/20.0)::integer AS page FROM
    (SELECT id,row_number() OVER(ORDER BY coalesce(ends_on<$2::date,false) ASC,LEAST(CASE WHEN registration='pending' THEN register_by END,ends_on) ASC NULLS LAST,lower(title),id) AS position FROM wallet_card_benefits) ranked WHERE id=$1::uuid`,[walletId(id),cardDate(today,true)]);
  if (!row) throw new WalletError("not-found");
  return row.page;
}
