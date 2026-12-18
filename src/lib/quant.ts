import "server-only";
import { createResearchStore } from "@/lib/company-research-store";

export { ResearchError as QuantError } from "@/lib/company-research-store";
export type { ResearchCompany as QuantCompany, ResearchMaterial as QuantMaterial } from "@/lib/company-research-store";

export const {
  getPositions: getQuantPositions,
  savePosition: saveQuantPosition,
  deletePosition: deleteQuantPosition,
  getIndex: getQuantIndex,
  getCompany: getQuantCompany,
  saveCompany: saveQuantCompany,
  updateField: updateQuantField,
  deleteCompany: deleteQuantCompany,
  saveMaterial: saveQuantMaterial,
  deleteMaterial: deleteQuantMaterial
} = createResearchStore("quant");
