import "server-only";
import { createResearchStore } from "@/lib/company-research-store";

export { ResearchError as OthersError } from "@/lib/company-research-store";
export type {
  ResearchCompany as OthersCompany,
  ResearchMaterial as OthersMaterial,
} from "@/lib/company-research-store";

export const {
  getPositions: getOthersPositions,
  savePosition: saveOthersPosition,
  deletePosition: deleteOthersPosition,
  getIndex: getOthersIndex,
  getCompany: getOthersCompany,
  saveCompany: saveOthersCompany,
  updateField: updateOthersField,
  deleteCompany: deleteOthersCompany,
  saveMaterial: saveOthersMaterial,
  deleteMaterial: deleteOthersMaterial,
} = createResearchStore("others");
