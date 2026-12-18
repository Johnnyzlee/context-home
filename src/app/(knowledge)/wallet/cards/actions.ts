"use server";
import { savedLocation } from "@/lib/wallet-navigation";
import { requireSession } from "@/lib/auth-server";
import { redirect } from "next/navigation";
import { WalletError, walletId } from "@/lib/wallet-format";
import {
  saveCard,
  deleteCard,
  saveCardBill,
  deleteCardBill,
  saveCardBenefit,
  deleteCardBenefit,
  saveCardRepayment,
  markCardBillPaid,
  deleteCardRepayment,
  getCardRecordPage,
} from "@/lib/wallet-cards";
import { BillValidationError, type BillFieldErrors } from "@/lib/wallet-card-format";
import { dateKeyInHongKong } from "@/lib/calendar";

// Wallet reads are uncached. Return feedback without re-rendering the old editor:
// successful forms load fresh server data at their destination. Mark as paid
// explicitly refreshes its current Credit view in the client feedback provider.
export async function submitCardAction(
  data: FormData,
): Promise<{ location?: string; error?: string; fieldErrors?: BillFieldErrors }> {
  await requireSession("owner");
  const input: Record<string, string> = {};
  for (const [key, value] of data)
    if (typeof value === "string") input[key] = value;
  try {
    const operation = input.operation;
    if (operation?.startsWith("delete-") && input.confirm_delete !== "yes")
      throw new WalletError("invalid-input");
    let location: string;
    if (operation === "save-card")
      location = `/wallet/cards/${await saveCard(input)}`;
    else if (operation === "delete-card") {
      await deleteCard(input);
      location = "/wallet/cards";
    } else {
      const root = `/wallet/cards/${walletId(input.card_id)}`;
      if (operation === "save-bill")
        location = `${root}/bills/${await saveCardBill(input)}`;
      else if (operation === "delete-bill") {
        await deleteCardBill(input);
        location = `${root}?view=bills`;
      } else if (operation === "save-benefit") {
        const id = await saveCardBenefit(input);
        location = await savedLocation(
          getCardRecordPage(input.card_id, "benefit", id, dateKeyInHongKong(new Date())),
          page => `${root}?view=benefits&filter=all&page=${page}`, `benefit-${id}`,
        );
      } else if (operation === "delete-benefit") {
        await deleteCardBenefit(input);
        location = `${root}?view=benefits`;
      } else if (operation === "save-repayment" || operation === "mark-paid") {
        const id = operation === "mark-paid" ? await markCardBillPaid(input) : await saveCardRepayment(input);
        const bill = `${root}/bills/${walletId(input.bill_id)}`;
        location = operation === "mark-paid" ? `${bill}#repayment-${id}` : await savedLocation(
          getCardRecordPage(input.card_id, "repayment", id, dateKeyInHongKong(new Date()), input.bill_id),
          page => `${bill}?page=${page}`, `repayment-${id}`,
        );
      } else if (operation === "delete-repayment") {
        await deleteCardRepayment(input);
        location = `${root}/bills/${walletId(input.bill_id)}`;
      } else throw new WalletError("invalid-input");
    }
    return { location };
  } catch (error) {
    if (error instanceof BillValidationError) return { error: error.code, fieldErrors: error.fieldErrors };
    return {
      error: error instanceof WalletError ? error.code : "storage-unavailable",
    };
  }
}

export async function cardFormAction(data: FormData) {
  await requireSession("owner");
  const result = await submitCardAction(data);
  if (result.location) redirect(result.location);
  redirect("/wallet/cards?error=save-failed");
}
