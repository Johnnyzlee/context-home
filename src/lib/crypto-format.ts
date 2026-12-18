import { quantBack } from "@/lib/quant-format";
export const CRYPTO_ROOT = "/career/crypto";
export function cryptoBack(value: string) { return quantBack(value, CRYPTO_ROOT); }
export { quantId as cryptoId } from "@/lib/quant-format";
