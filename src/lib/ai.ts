import "server-only";
import { createResearchStore } from "@/lib/company-research-store";

export { ResearchError as AiError } from "@/lib/company-research-store";
export type { ResearchCompany as AiCompany, ResearchMaterial as AiMaterial } from "@/lib/company-research-store";

export const {
  getPositions: getAiPositions,
  savePosition: saveAiPosition,
  deletePosition: deleteAiPosition,
  getIndex: getAiIndex,
  getCompany: getAiCompany,
  saveCompany: saveAiCompany,
  updateField: updateAiField,
  deleteCompany: deleteAiCompany,
  saveMaterial: saveAiMaterial,
  deleteMaterial: deleteAiMaterial
} = createResearchStore("ai");
