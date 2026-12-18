"use client";
import { useTranslations } from "@/lib/i18n/client";

import { beginSubmission } from "@/lib/form-submission";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitDiaryAction } from "@/app/(knowledge)/diary/actions";

const errors: Record<string, string> = {
  "date-exists":
    "An entry already exists for this date. Your text is still here; edit that entry or add a message instead.",
  "invalid-input": "Check the date and text length. Your input is still here.",
  conflict:
    "This record changed or was deleted in another view. Your input is still here; copy it before refreshing.",
  "not-found": "This diary entry no longer exists. Your input is still here.",
  "storage-unavailable": "Diary storage is unavailable. Your input is still here; try again later.",
};

type DiaryFormButtonProps = {
  children: React.ReactNode;
  className?: string;
  confirmation?: string;
};

// Enhance only this server-rendered form. Stored Diary bodies are never props
// of this control and drafts are never written to browser storage.
export function DiaryFormButton({
  children,
  className = "diary-button diary-button-primary",
  confirmation,
}: DiaryFormButtonProps) {
  const tr = useTranslations();
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (error) feedback.current?.focus();
  }, [error]);
  useEffect(() => {
    const form = button.current?.form;
    if (!form) return;
    const submit = (event: SubmitEvent) => {
      // Do not invoke React's form action/reset path for expected failures.
      event.preventDefault();
      if (busy.current || (confirmation && !window.confirm(confirmation))) return;
      busy.current = true;
      const { data, unlock } = beginSubmission(form);
      if (confirmation) data.set("confirm_delete", "yes");
      setError("");
      setStatus("");
      start(async () => {
        let leaving = false;
        try {
          const result = await submitDiaryAction(data);
          if (result.location) {
            window.location.assign(result.location);
            leaving = true;
          } else if (result.error) setError(errors[result.error] ?? errors["storage-unavailable"]);
          else if (result.status) {
            form.reset();
            setStatus(result.status);
            router.refresh();
          }
        } catch {
          setError(
            tr("The request could not finish. Your input is still here; check your connection and login."),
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
  }, [tr, confirmation, router]);

  return (
    <>
      {error ? (
        <p ref={feedback} tabIndex={-1} className="diary-inline-error" role="alert">
          {tr(error)}
        </p>
      ) : null}
      {status ? (
        <p className="diary-inline-success" role="status">
          {status}
        </p>
      ) : null}
      <button
        ref={button}
        className={className}
        type="submit"
        disabled={!ready || pending}
        aria-busy={pending}
      >
        {pending ? tr("Saving…") : children}
      </button>
      <noscript>
        <p>{tr("Enable JavaScript to save changes and confirm deletion.")}</p>
      </noscript>
    </>
  );
}
