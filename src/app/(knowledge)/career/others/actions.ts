"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { othersBack, othersId, OTHERS_ROOT } from "@/lib/others-format";
import {
  saveOthersPosition,
  deleteOthersPosition,
  deleteOthersCompany,
  deleteOthersMaterial,
  OthersError,
  saveOthersCompany,
  saveOthersMaterial,
  updateOthersField,
} from "@/lib/others";

export async function submitOthersAction(
  data: FormData,
): Promise<{ location?: string; error?: string }> {
  await requireSession("owner");
  const input: Record<string, string> = {};
  for (const [key, value] of data.entries())
    if (typeof value === "string") input[key] = value;
  const back = othersBack(input.back ?? "");
  let companyId = input.company_id || input.id;
  try {
    switch (input.operation) {
      case "save-position": {
        const positionId = await saveOthersPosition(input);
        return {
          location: `${OTHERS_ROOT}/${companyId}?back=${encodeURIComponent(back)}#position-${positionId}`,
        };
      }
      case "delete-position":
        await deleteOthersPosition(input);
        break;
      case "save-company":
        companyId = await saveOthersCompany(input);
        break;
      case "update-field":
        companyId = await updateOthersField(input);
        break;
      case "delete-company":
        await deleteOthersCompany(input);
        return { location: back };
      case "save-material":
        await saveOthersMaterial(input);
        break;
      case "delete-material":
        await deleteOthersMaterial(input);
        break;
      default:
        throw new OthersError("invalid-input");
    }
  } catch (error) {
    return {
      error: error instanceof OthersError ? error.code : "storage-unavailable",
    };
  }
  if (input.operation === "update-field" && input.context === "index")
    return { location: `${back}#company-${companyId}` };
  return {
    location: `${OTHERS_ROOT}/${companyId}?back=${encodeURIComponent(back)}`,
  };
}
export async function othersFormAction(data: FormData) {
  const result = await submitOthersAction(data);
  if (result.location) redirect(result.location);
  const id = String(data.get("company_id") || data.get("id") || "");
  const path = othersId(id) ? `${OTHERS_ROOT}/${id}` : OTHERS_ROOT;
  redirect(`${path}?error=${result.error || "storage-unavailable"}`);
}
