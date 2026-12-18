"use server";
import { saveMembership, deleteMembership, getMembershipPage } from "@/lib/wallet-memberships";
import { membershipPath } from "@/lib/wallet-membership-format";
import { savedLocation } from "@/lib/wallet-navigation";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { deleteSubscription, saveSubscription, deleteSubscriptionHistory, saveSubscriptionHistory, getSubscriptionHistoryPage } from "@/lib/wallet";
import { WalletError, walletBack, walletHistoryPath } from "@/lib/wallet-format";

import {saveAccount, deleteAccount, saveTopup, deleteTopup, getTopupPage} from "@/lib/wallet-accounts";
import {accountBack, topupsPath} from "@/lib/wallet-account-format";

// Wallet reads are uncached. Return feedback without re-rendering the old editor:
// successful forms load fresh server data at their destination. Mark as paid
// explicitly refreshes its current Credit view in the client feedback provider.
export async function submitWalletAction(data: FormData): Promise<{location?:string;error?:string}> {
  await requireSession("owner");
  const input: Record<string,string> = {};
  for (const [key, value] of data) if (typeof value === "string") input[key] = value;
  const back = walletBack(input.back);
  try {
    if (input.operation === "save-membership") {
      const id = await saveMembership(input);
      return { location: await savedLocation(getMembershipPage(id), page => membershipPath("", page), `membership-${id}`) };
    }
    if (input.operation === "delete-membership") {
      if (input.confirm_delete !== "yes") throw new WalletError("invalid-input");
      const categories = data.getAll("category").filter(value => typeof value === "string");
      const location = membershipPath(input.q, Number(input.page), categories);
      await deleteMembership(input);
      return { location };
    }
    if (["save-account", "delete-account", "save-topup", "delete-topup"].includes(input.operation)) {
      const accountReturn = accountBack(input.back);
      let location: string;
      if (input.operation === "save-account") location = `${accountReturn}#account-${await saveAccount(input)}`;
      else if (input.operation === "delete-account") {
        if (input.confirm_delete !== "yes") throw new WalletError("invalid-input");
        await deleteAccount(input); location = accountReturn;
      } else if (input.operation === "save-topup") {
        const id = await saveTopup(input);
        location = await savedLocation(getTopupPage(input.account_id,id), page => topupsPath(input.account_id, accountReturn, page), `topup-${id}`);
      } else {
        if (input.confirm_delete !== "yes") throw new WalletError("invalid-input");
        await deleteTopup(input); location = topupsPath(input.account_id, accountReturn, Number(input.history_page));
      }
      return {location};
    }
    if (input.operation === "save-history") {
      const id = await saveSubscriptionHistory(input);
      return {location: await savedLocation(getSubscriptionHistoryPage(input.subscription_id, id),
        page => walletHistoryPath(input.subscription_id, back, page), `history-${id}`)};
    }
    if (input.operation === "delete-history") {
      if (input.confirm_delete !== "yes") throw new WalletError("invalid-input");
      await deleteSubscriptionHistory(input);
      return {location: walletHistoryPath(input.subscription_id, back, Number(input.history_page))};
    }
    if (input.operation === "delete") {
      if (input.confirm_delete !== "yes") throw new WalletError("invalid-input");
      await deleteSubscription(input);
      return {location: back};
    }
    if (input.operation !== "save") throw new WalletError("invalid-input");
    const id = await saveSubscription(input);
    return {location: `${back}#subscription-${id}`};
  } catch (error) { return {error: error instanceof WalletError ? error.code : "storage-unavailable"}; }
}
export async function walletFormAction(data: FormData) {
  await requireSession("owner");
  const result = await submitWalletAction(data);
  if (result.location) redirect(result.location);
  redirect(`/wallet?error=${result.error || "storage-unavailable"}`);
}
