import "server-only";
import { createHash } from "node:crypto";
import { requireSession } from "@/lib/auth-server";
import { walletId, WalletError, type SubscriptionInput } from "@/lib/wallet-format";

type Query = <T>(source: string, parameters: unknown[]) => Promise<T[]>;

function receipt(scope: string, input: SubscriptionInput) {
  const fields = Object.keys(input)
    .sort()
    .filter((key) => !["back", "history_page", "request_id"].includes(key))
    .map((key) => [key, input[key]]);
  return [
    walletId(input.request_id),
    createHash("sha256")
      .update(JSON.stringify([scope, fields]))
      .digest("hex"),
  ];
}

// Record the key inside RETURNING, including when a parent CTE adjusted a balance.
// A duplicate key rolls the entire statement back. Use a new read snapshot to
// see the winning concurrent transaction or recover a lost acknowledgement.
export async function createWalletRecord(
  query: Query,
  scope: string,
  input: SubscriptionInput,
  insert: string,
  values: unknown[],
) {
  await requireSession("owner");
  if (!input.request_id) return query<{ id: string }>(insert + " RETURNING id", values); // legacy forms
  const [key, digest] = receipt(scope, input);
  let failure: unknown;
  try {
    const rows = await query<{ id: string }>(
      insert +
        ` RETURNING record_wallet_creation($${values.length + 1}::uuid,$${values.length + 2},id) AS id`,
      [...values, key, digest],
    );
    if (rows.length) return rows;
  } catch (error) {
    failure = error;
  }
  const [saved] = await query<{ id: string; fingerprint: string }>(
    "SELECT record_id AS id, fingerprint FROM wallet_creation_receipts WHERE request_id=$1::uuid",
    [key],
  );
  if (saved) {
    if (saved.fingerprint !== digest) throw new WalletError("conflict");
    return [{ id: saved.id }];
  }
  if (failure) throw failure;
  return [];
}
