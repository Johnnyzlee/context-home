import { PlanningText } from "@/components/planning-text";
import type { PlanningLanguage } from "@/lib/planning-language";
import { applicationNoteLinks } from "@/lib/wallet-note-links";

export function ApplicationText({ children, fallback }: { children: string; fallback?: PlanningLanguage }) {
  return (
    <span className="application-text">
      {applicationNoteLinks(children).map((part, i) => {
        const label = <PlanningText fallback={fallback}>{part.text}</PlanningText>;
        return part.href ? (
          <a key={i} href={part.href} target="_blank" rel="noopener noreferrer">
            {label}
          </a>
        ) : (
          <span key={i}>{label}</span>
        );
      })}
    </span>
  );
}
