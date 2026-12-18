import { quantBack } from "@/lib/quant-format";
export const AI_ROOT = "/career/ai";
export const AI_TITLE = "AI & Tech";
export function aiBack(value: string) { return quantBack(value, AI_ROOT); }
export { quantId as aiId } from "@/lib/quant-format";
