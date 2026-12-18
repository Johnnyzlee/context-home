import "server-only";
import { createResearchStore } from "@/lib/company-research-store";

export { ResearchError as CryptoError } from "@/lib/company-research-store";
export type { ResearchCompany as CryptoCompany, ResearchMaterial as CryptoMaterial } from "@/lib/company-research-store";

export const {
  getPositions: getCryptoPositions,
  savePosition: saveCryptoPosition,
  deletePosition: deleteCryptoPosition,
  getIndex: getCryptoIndex,
  getCompany: getCryptoCompany,
  saveCompany: saveCryptoCompany,
  updateField: updateCryptoField,
  deleteCompany: deleteCryptoCompany,
  saveMaterial: saveCryptoMaterial,
  deleteMaterial: deleteCryptoMaterial
} = createResearchStore("crypto");
