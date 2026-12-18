"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { aiBack, aiId, AI_ROOT } from "@/lib/ai-format";
import { saveAiPosition, deleteAiPosition, deleteAiCompany, deleteAiMaterial, AiError, saveAiCompany, saveAiMaterial, updateAiField } from "@/lib/ai";

export async function submitAiAction(data: FormData): Promise<{location?:string;error?:string}> {
  await requireSession("owner");
  const input: Record<string,string> = {};
  for (const [key,value] of data.entries()) if (typeof value === "string") input[key]=value;
  const back=aiBack(input.back ?? "");
  let companyId=input.company_id || input.id;
  try {
    switch (input.operation) {
      case "save-position": {
        const positionId=await saveAiPosition(input);
        return {location:`${AI_ROOT}/${companyId}?back=${encodeURIComponent(back)}#position-${positionId}`};
      }
      case "delete-position": await deleteAiPosition(input); break;
      case "save-company": companyId=await saveAiCompany(input); break;
      case "update-field": companyId=await updateAiField(input); break;
      case "delete-company": await deleteAiCompany(input); return {location:back};
      case "save-material": await saveAiMaterial(input); break;
      case "delete-material": await deleteAiMaterial(input); break;
      default: throw new AiError("invalid-input");
    }
  } catch (error) { return {error:error instanceof AiError?error.code:"storage-unavailable"}; }
  if (input.operation === "update-field" && input.context === "index") return {location:`${back}#company-${companyId}`};
  return {location:`${AI_ROOT}/${companyId}?back=${encodeURIComponent(back)}`};
}
export async function aiFormAction(data: FormData) {
  const result=await submitAiAction(data);
  if (result.location) redirect(result.location);
  const id=String(data.get("company_id")||data.get("id")||"");
  const path=aiId(id)?`${AI_ROOT}/${id}`:AI_ROOT;
  redirect(`${path}?error=${result.error||"storage-unavailable"}`);
}
