"use client";
import { useTranslations } from "@/lib/i18n/client";

import { beginSubmission } from "@/lib/form-submission";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { submitQuantAction } from "@/app/(knowledge)/career/quant/actions";

const errors: Record<string, string> = {
  "invalid-input": "Check the required fields, text limits, dates, and HTTP(S) links.",
  conflict: "This record changed in another view. Copy your text before refreshing and trying again.",
  duplicate: "A matching company or position already exists. Check the saved entries.",
  "not-found": "This record no longer exists.",
  "storage-unavailable": "Your changes could not be saved. Your text is still here; try again later.",
};
// Stored fields and triggers are rendered by the server; this component only
// supplies modal behavior around the rendered slots.
export function QuantDialog({
  trigger,
  children,
  label,
  cell = false,
}: {
  trigger: ReactNode;
  children: ReactNode;
  label: string;
  cell?: boolean;
}) {
  const tr = useTranslations();
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={cell ? "quant-cell-button" : "diary-button diary-button-secondary"}
        aria-label={label}
        onClick={() => ref.current?.showModal()}
      >
        {trigger}
      </button>
      <dialog ref={ref} className="quant-dialog" aria-label={label}>
        <button
          type="button"
          className="quant-dialog-close diary-button diary-button-secondary"
          aria-label={tr("Close dialog")}
          onClick={() => ref.current?.close()}
        >
          ×
        </button>
        {children}
      </dialog>
    </>
  );
}
export function QuantSubmit({
  label,
  confirm = false,
  action = submitQuantAction,
}: {
  label?: string;
  confirm?: boolean;
  action?: typeof submitQuantAction;
}) {
  const tr = useTranslations();
  const ref = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const confirmation = useRef<HTMLDialogElement>(null);
  const resolveConfirmation = useRef<((approved: boolean) => void) | null>(null);
  const answer = (approved: boolean) => {
    confirmation.current?.close();
    resolveConfirmation.current?.(approved);
    resolveConfirmation.current = null;
  };
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const submit = async (event: SubmitEvent) => {
      event.preventDefault();
      if (busy.current) return;
      busy.current = true;
      if (confirm) {
        const approved = await new Promise<boolean>((resolve) => {
          resolveConfirmation.current = resolve;
          confirmation.current?.showModal();
        });
        if (!approved) {
          busy.current = false;
          return;
        }
      }
      setError("");
      const { data, unlock } = beginSubmission(form);
      start(async () => {
        let leaving = false;
        try {
          const result = await action(data);
          if (result.location) {
            const target = new URL(result.location, window.location.origin);
            if (target.pathname === location.pathname && target.search === location.search) {
              history.replaceState(history.state, "", target.href);
              location.reload();
            } else location.assign(target.href);
            leaving = true;
          } else setError(errors[result.error || ""] || errors["storage-unavailable"]);
        } catch {
          setError(
            tr("The request could not finish. Your text is still here; check your connection and login."),
          );
        } finally {
          if (!leaving) {
            unlock();
            busy.current = false;
          }
        }
      });
    };
    const resetError = () => setError("");
    form.addEventListener("reset", resetError);
    form.addEventListener("submit", submit);
    setReady(true);
    return () => {
      form.removeEventListener("reset", resetError);
      form.removeEventListener("submit", submit);
    };
  }, [tr, confirm, action]);
  return (
    <div className="quant-submit">
      {confirm ? (
        <dialog
          ref={confirmation}
          className="quant-dialog"
          aria-label={tr("Confirm deletion")}
          onCancel={(event) => {
            event.preventDefault();
            answer(false);
          }}
        >
          <h2>{tr("Delete this record?")}</h2>
          <p className="quant-help">
            {tr(
              "This cannot be undone. Deleting a company also deletes its positions and research material.",
            )}
          </p>
          <div className="quant-actions">
            <button
              type="button"
              className="diary-button diary-button-secondary"
              onClick={() => answer(false)}
            >
              {tr("Cancel deletion")}
            </button>
            <button type="button" className="diary-button diary-button-primary" onClick={() => answer(true)}>
              {tr("Delete permanently")}
            </button>
          </div>
        </dialog>
      ) : null}
      {error ? (
        <p role="alert" className="diary-inline-error">
          {tr(error)}
        </p>
      ) : null}
      <button
        ref={ref}
        type="submit"
        className={`diary-button ${confirm ? "diary-button-secondary" : "diary-button-primary"}`}
        disabled={pending || (confirm && !ready)}
        aria-busy={pending}
      >
        {pending ? tr("Saving…") : (label ?? tr("Save"))}
      </button>
    </div>
  );
}
