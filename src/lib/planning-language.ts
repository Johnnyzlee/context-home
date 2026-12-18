// Native form fields have one lang attribute. Use the first strong script,
// ignoring dates, punctuation and emoji. Old hints only resolve neutral text.
const han = /\p{Script=Han}/u;
const latin = /\p{Script=Latin}/u;
export type PlanningLanguage = "en" | "zh-CN";

export function planningLanguage(text: string, fallback: PlanningLanguage = "en"): PlanningLanguage {
  for (const char of text) {
    if (han.test(char)) return "zh-CN";
    if (latin.test(char)) return "en";
  }
  return fallback;
}

// Keep intervening spaces, punctuation and numbers with the preceding run.
// Slice the original string so copying it never normalizes or rewrites it.
export function planningRuns(text: string, fallback?: PlanningLanguage) {
  const runs: { lang: PlanningLanguage; value: string }[] = [];
  let start = 0;
  let lang: PlanningLanguage | undefined;
  for (const match of text.matchAll(/\p{Script=Han}+|\p{Script=Latin}+/gu)) {
    const next = han.test(match[0]) ? "zh-CN" : "en";
    if (lang && next !== lang) {
      runs.push({ lang, value: text.slice(start, match.index) });
      start = match.index;
    }
    lang = next;
  }
  runs.push({ lang: lang ?? fallback ?? "en", value: text.slice(start) });
  return runs;
}
