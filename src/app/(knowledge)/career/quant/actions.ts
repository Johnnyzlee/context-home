"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { quantBack, quantId, QUANT_ROOT } from "@/lib/quant-format";
import { saveQuantPosition, deleteQuantPosition, deleteQuantCompany, deleteQuantMaterial, QuantError, saveQuantCompany, saveQuantMaterial, updateQuantField } from "@/lib/quant";

export async function submitQuantAction(data: FormData): Promise<{location?:string;error?:string}> {
  await requireSession("owner");
  const input: Record<string,string> = {};
  for (const [key,value] of data.entries()) if (typeof value === "string") input[key]=value;
  const back=quantBack(input.back ?? "");
  let companyId=input.company_id || input.id;
  try {
    switch (input.operation) {
      case "save-position": {
        const positionId=await saveQuantPosition(input);
        return {location:`${QUANT_ROOT}/${companyId}?back=${encodeURIComponent(back)}#position-${positionId}`};
      }
      case "delete-position": await deleteQuantPosition(input); break;
      case "save-company": companyId=await saveQuantCompany(input); break;
      case "update-field": companyId=await updateQuantField(input); break;
      case "delete-company": await deleteQuantCompany(input); return {location:back};
      case "save-material": await saveQuantMaterial(input); break;
      case "delete-material": await deleteQuantMaterial(input); break;
      default: throw new QuantError("invalid-input");
    }
  } catch (error) { return {error:error instanceof QuantError?error.code:"storage-unavailable"}; }
  if (input.operation === "update-field" && input.context === "index") return {location:`${back}#company-${companyId}`};
  return {location:`${QUANT_ROOT}/${companyId}?back=${encodeURIComponent(back)}`};
}
export async function quantFormAction(data: FormData) {
  const result=await submitQuantAction(data);
  if (result.location) redirect(result.location);
  const id=String(data.get("company_id")||data.get("id")||"");
  const path=quantId(id)?`${QUANT_ROOT}/${id}`:QUANT_ROOT;
  redirect(`${path}?error=${result.error||"storage-unavailable"}`);
}
