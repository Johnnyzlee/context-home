"use client";
import { useTranslations } from "@/lib/i18n/client";

import { beginSubmission } from "@/lib/form-submission";

import { useEffect, useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { submitThreadAction } from "@/app/(knowledge)/threads/actions";
import { threadOrderLabels, type ThreadOrder } from "@/lib/thread-format";

const errors: Record<string, string> = {
  "status-unchanged":
    "The status has not changed. Choose a different status, or save your thought as an update or comment. Clear the reason to change only the review date.",
  "invalid-input": "Check the fields and text limits. Choose valid dates and up to 12 tags.",
  conflict:
    "This item changed in another view. Your text is still here; copy it before refreshing and trying again.",
  "not-found": "This item no longer exists. Your text is still here.",
  "storage-unavailable": "Threads could not be saved. Your text is still here; try again later.",
};

// Enhance a server-rendered form without receiving stored bodies or database records.
export function ThreadSubmit({
  label,
  secondary = false,
  confirmation,
  iconOnly = false,
}: {
  label: string;
  secondary?: boolean;
  confirmation?: string;
  iconOnly?: boolean;
}) {
  const tr = useTranslations();
  const ref = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const submit = (event: SubmitEvent) => {
      event.preventDefault();
      if (busy.current || (confirmation && !window.confirm(confirmation))) return;
      busy.current = true;
      setError("");
      const { data, unlock } = beginSubmission(form);
      startTransition(async () => {
        let leaving = false;
        try {
          const result = await submitThreadAction(data);
          if (result.location) {
            const destination = new URL(result.location, window.location.origin);
            if (
              destination.pathname === window.location.pathname &&
              destination.search === window.location.search
            ) {
              // A fragment-only navigation does not fetch the updated record.
              window.history.replaceState(window.history.state, "", destination.href);
              window.location.reload();
            } else window.location.assign(destination.href);
            leaving = true;
          } else setError(errors[result.error ?? ""] ?? errors["storage-unavailable"]);
        } catch {
          setError(
            tr(
              "The request could not finish. Your text is still here; check your connection and login, then try again.",
            ),
          );
        } finally {
          if (!leaving) {
            unlock();
            busy.current = false;
          }
        }
      });
    };
    form.addEventListener("submit", submit);
    setReady(true);
    return () => form.removeEventListener("submit", submit);
  }, [tr, confirmation]);
  return (
    <div className={`thread-submit${iconOnly ? " thread-icon-submit" : ""}`}>
      {error ? (
        <p className="diary-inline-error" role="alert">
          {tr(error)}
        </p>
      ) : null}
      <button
        ref={ref}
        className={
          iconOnly
            ? "diary-icon-button diary-danger-button"
            : `diary-button ${secondary ? "diary-button-secondary" : "diary-button-primary"}`
        }
        type="submit"
        disabled={pending || (iconOnly && !ready)}
        aria-busy={pending}
        title={iconOnly ? label : undefined}
      >
        {iconOnly ? (
          <>
            <Trash2 aria-hidden="true" />
            <span className="sr-only">{pending ? tr("Deleting…") : label}</span>
          </>
        ) : pending ? (
          tr("Saving…")
        ) : (
          label
        )}
      </button>
    </div>
  );
}

export function ThreadOrderControl({
  threadId,
  back,
  order,
}: {
  threadId: string;
  back: string;
  order: ThreadOrder;
}) {
  const tr = useTranslations();
  return (
    <form action={`/threads/${threadId}`} className="thread-order">
      {back !== "/threads" ? <input type="hidden" name="back" value={back} /> : null}
      <label htmlFor="timeline-order">{tr("Sort by")}</label>
      <select
        id="timeline-order"
        name="order"
        defaultValue={order}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        {Object.entries(threadOrderLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {tr(label)}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="diary-button diary-button-secondary">
          {tr("Apply")}
        </button>
      </noscript>
    </form>
  );
}

export function ThreadFilterEnhancer() {
  useEffect(() => {
    const form = document.getElementById("thread-filters") as HTMLFormElement | null;
    const all = form?.querySelector<HTMLInputElement>("[data-all-tags]");
    if (!form || !all) return;
    const choices = [...form.querySelectorAll<HTMLInputElement>("[data-tag-choice]")];
    all.indeterminate = choices.some((input) => input.checked) && !choices.every((input) => input.checked);
    const change = (event: Event) => {
      if (event.target === all)
        choices.forEach((input) => {
          input.checked = all.checked;
        });
      form.requestSubmit();
    };
    form.addEventListener("change", change);
    return () => form.removeEventListener("change", change);
  }, []);
  return null;
}
