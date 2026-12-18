"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { cryptoBack, cryptoId, CRYPTO_ROOT } from "@/lib/crypto-format";
import { saveCryptoPosition, deleteCryptoPosition, deleteCryptoCompany, deleteCryptoMaterial, CryptoError, saveCryptoCompany, saveCryptoMaterial, updateCryptoField } from "@/lib/crypto";

export async function submitCryptoAction(data: FormData): Promise<{location?:string;error?:string}> {
  await requireSession("owner");
  const input: Record<string,string> = {};
  for (const [key,value] of data.entries()) if (typeof value === "string") input[key]=value;
  const back=cryptoBack(input.back ?? "");
  let companyId=input.company_id || input.id;
  try {
    switch (input.operation) {
      case "save-position": {
        const positionId=await saveCryptoPosition(input);
        return {location:`${CRYPTO_ROOT}/${companyId}?back=${encodeURIComponent(back)}#position-${positionId}`};
      }
      case "delete-position": await deleteCryptoPosition(input); break;
      case "save-company": companyId=await saveCryptoCompany(input); break;
      case "update-field": companyId=await updateCryptoField(input); break;
      case "delete-company": await deleteCryptoCompany(input); return {location:back};
      case "save-material": await saveCryptoMaterial(input); break;
      case "delete-material": await deleteCryptoMaterial(input); break;
      default: throw new CryptoError("invalid-input");
    }
  } catch (error) { return {error:error instanceof CryptoError?error.code:"storage-unavailable"}; }
  if (input.operation === "update-field" && input.context === "index") return {location:`${back}#company-${companyId}`};
  return {location:`${CRYPTO_ROOT}/${companyId}?back=${encodeURIComponent(back)}`};
}
export async function cryptoFormAction(data: FormData) {
  const result=await submitCryptoAction(data);
  if (result.location) redirect(result.location);
  const id=String(data.get("company_id")||data.get("id")||"");
  const path=cryptoId(id)?`${CRYPTO_ROOT}/${id}`:CRYPTO_ROOT;
  redirect(`${path}?error=${result.error||"storage-unavailable"}`);
}
