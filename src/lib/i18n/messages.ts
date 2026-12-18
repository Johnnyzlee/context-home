import zhCN from "./zh-CN.json";

export type Locale = "en" | "zh-CN";
export const languageCookie = "context-home-language";
const messages: Readonly<Record<string, string>> = zhCN;

// Look up interface copy only. Never pass user content, form values or API keys.
function forLanguage(locale: Locale) {
  function translate(key: string): string {
    if (locale === "en" || !Object.hasOwn(messages, key)) return key;
    return messages[key];
  }
  return Object.assign(translate, { locale, zh: locale === "zh-CN" });
}

export type Translate = ReturnType<typeof forLanguage>;
const en = forLanguage("en");
const zh = forLanguage("zh-CN");
export function translations(value?: string) {
  return value === "zh-CN" ? zh : en;
}
