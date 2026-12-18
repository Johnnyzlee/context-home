import { quantBack } from "@/lib/quant-format";
export const OTHERS_ROOT = "/career/others";
export const OTHERS_TITLE = "Others";
export function othersBack(value: string) {
  return quantBack(value, OTHERS_ROOT);
}
export { quantId as othersId } from "@/lib/quant-format";
