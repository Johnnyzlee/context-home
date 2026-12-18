import "server-only";
import { planningRuns, type PlanningLanguage } from "@/lib/planning-language";

export function PlanningText({
  children,
  fallback,
}: {
  children: string;
  fallback?: PlanningLanguage;
}) {
  const runs = planningRuns(children, fallback);
  return (
    <span lang={runs[0].lang}>
      {runs.map(({ lang, value }, index) =>
        lang === runs[0].lang ? value : <span key={index} lang={lang}>{value}</span>,
      )}
    </span>
  );
}
