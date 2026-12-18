"use client";
import { useTranslations } from "@/lib/i18n/client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

type CopyState = "idle" | "copied" | "failed";

export function CopyEmailSubjectButton() {
  const tr = useTranslations();
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
      }
    };
  }, []);

  async function copySubject(event: React.MouseEvent<HTMLButtonElement>) {
    const subject = event.currentTarget.parentElement?.querySelector("[data-email-subject]")?.textContent;
    try {
      if (!subject) throw new Error("missing-subject");
      await navigator.clipboard.writeText(subject);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }

    if (resetTimer.current) {
      clearTimeout(resetTimer.current);
    }

    resetTimer.current = setTimeout(() => setCopyState("idle"), 2200);
  }

  const label =
    copyState === "copied" ? tr("Copied") : copyState === "failed" ? tr("Copy failed") : tr("Copy subject");

  return (
    <button
      className="career-email-copy"
      type="button"
      onClick={copySubject}
      aria-label={tr("Copy email subject")}
    >
      {copyState === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span aria-live="polite">{label}</span>
    </button>
  );
}
