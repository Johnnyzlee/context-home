"use client";

import { createContext, useContext, type ReactNode } from "react";
import { translations, type Locale } from "@/lib/i18n/messages";

const Language = createContext<Locale>("en");

export function LanguageProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <Language.Provider value={locale}>{children}</Language.Provider>;
}

export function useTranslations() {
  return translations(useContext(Language));
}
