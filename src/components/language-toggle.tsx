"use client";

import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useTranslations } from "@/lib/i18n/client";
import { languageCookie } from "@/lib/i18n/messages";

export function LanguageToggle() {
  const { zh } = useTranslations();
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const next = zh ? "en" : "zh-CN";
  const label = zh ? "Switch to English" : "切换到简体中文";
  function switchLanguage() {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${languageCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    // Keep the current URL and mounted form state while Server Components update.
    startTransition(() => router.refresh());
  }
  return (
    <button
      className="icon-button language-toggle"
      type="button"
      lang={next}
      aria-label={label}
      title={label}
      aria-busy={pending}
      disabled={pending}
      onClick={switchLanguage}
    >
      <Languages aria-hidden="true" />
      {zh ? "English" : "中文"}
    </button>
  );
}
