import "server-only";
import { cache, use } from "react";
import { cookies } from "next/headers";
import { languageCookie, translations } from "@/lib/i18n/messages";

// Cache per render, never in a process-wide mutable locale.
export const getTranslations = cache(async () => {
  const choice = (await cookies()).get(languageCookie)?.value;
  return translations(choice);
});

export function useTranslations() {
  return use(getTranslations());
}
