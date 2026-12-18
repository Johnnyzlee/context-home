import "server-only";
import { WalletError } from "@/lib/wallet-format";

// Only the destination is still pending here. The write has already committed.
export async function savedLocation(
  lookup: Promise<number>,
  path: (page: number) => string,
  anchor: string,
) {
  try {
    return `${path(await lookup)}#${anchor}`;
  } catch (error) {
    if (!(error instanceof WalletError)) throw error;
    const fallback = path(1);
    return fallback + (fallback.includes("?") ? "&" : "?") + "saved=unlocated";
  }
}
