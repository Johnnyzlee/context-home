"use server";
import { savedLocation } from "@/lib/wallet-navigation";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { WalletError } from "@/lib/wallet-format";
import { saveBenefit, deleteBenefit, getBenefitPage } from "@/lib/wallet-benefits";
import { dateKeyInHongKong } from "@/lib/calendar";
import type { BillFieldErrors } from "@/lib/wallet-card-format";

// Wallet reads are uncached. Return feedback without re-rendering the old editor:
// successful forms load fresh server data at their destination. Mark as paid
// explicitly refreshes its current Credit view in the client feedback provider.
export async function submitBenefitAction(data: FormData): Promise<{location?:string;error?:string;fieldErrors?:BillFieldErrors}> {
  await requireSession("owner");
  const input: Record<string,string> = {};
  for (const [key,value] of data) if (typeof value === "string") input[key]=value;
  try {
    let location: string;
    if (input.operation === "save-benefit") {
      const id = await saveBenefit(input);
      location = await savedLocation(getBenefitPage(id,dateKeyInHongKong(new Date())),
        page => `/wallet/benefits?filter=all&page=${page}`, `benefit-${id}`);
    } else if (input.operation === "delete-benefit" && input.confirm_delete === "yes") {
      await deleteBenefit(input);
      location = "/wallet/benefits";
    } else throw new WalletError("invalid-input");
    return {location};
  } catch (error) { return {error:error instanceof WalletError ? error.code : "storage-unavailable"}; }
}
export async function benefitFormAction(data: FormData) {
  await requireSession("owner");
  const result = await submitBenefitAction(data);
  redirect(result.location ?? "/wallet/benefits?error=save-failed");
}
