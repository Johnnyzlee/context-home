"use client";
import { useTranslations } from "@/lib/i18n/client";

import { useState, type ReactNode } from "react";
import { saveProfile } from "@/app/(knowledge)/agents/actions";
import { beginSubmission } from "@/lib/form-submission";

const errors: Record<string, string> = {
  name: "Enter a name of up to 80 characters.",
  duplicate: "That name is already in use.",
  conflict: "This profile changed. Review the latest version before saving again.",
  secret: "Remove all API keys and authorization headers from the profile.",
  profile: "Check field lengths and remove control characters.",
};

export function AgentProfileForm({ children }: { children: ReactNode }) {
  const tr = useTranslations();
  const [error, setError] = useState("");
  return (
    <form
      method="post"
      className="agent-stack"
      autoComplete="off"
      onSubmit={async (e) => {
        e.preventDefault();
        if (e.currentTarget.hasAttribute("aria-busy")) return;
        const { data, unlock } = beginSubmission(e.currentTarget);
        setError("");
        try {
          const result = await saveProfile(data);
          if (result.location) {
            window.location.assign(result.location);
            return;
          }
          setError(result.error ?? "unavailable");
        } catch {
          setError("unavailable");
        }
        unlock();
      }}
    >
      {children}
      {error && (
        <p role="alert">
          {Object.hasOwn(errors, error)
            ? errors[error]
            : tr("Could not confirm the save. Review your input and try again.")}
        </p>
      )}
      <div>
        <button className="agent-button primary">{tr("Save profile")}</button>
      </div>
    </form>
  );
}
