"use client";
import { useTranslations } from "@/lib/i18n/client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  submitApplicationProgress,
  submitDeleteApplication,
  submitNewApplication,
} from "@/app/(knowledge)/career/applications/actions";
import { beginSubmission } from "@/lib/form-submission";
import { planningLanguage } from "@/lib/planning-language";

const errors: Record<string, string> = {
  "invalid-input":
    "Enter a valid date and description for each update, and check the text lengths. Your input is still here.",
  "not-found": "This application is no longer listed. Your input is still here.",
  conflict: "This record changed or was deleted in another view. Copy your changes before refreshing.",
  unavailable: "Could not confirm the save. Your input is still here. Check the list before trying again.",
};

export function ProgressSubmit({
  creating = false,
  deleteProof,
  children,
}: {
  creating?: boolean;
  deleteProof?: string;
  children?: ReactNode;
}) {
  const tr = useTranslations();
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const form = button.current?.form;
    if (!form) return;
    const updateLanguage = ({ target }: Event) => {
      if (
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement && target.type === "text")
      ) {
        target.lang = planningLanguage(target.value);
      }
    };
    const changeRows = (event: MouseEvent) => {
      const control =
        event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>("button[data-row-action]")
          : null;
      const list = control?.closest<HTMLElement>("[data-rows]");
      if (!control || !list || form.hasAttribute("aria-busy")) return;
      const row = control.closest<HTMLElement>("[data-row]");
      const type = control.dataset.rowAction;
      if (type === "add") {
        const blank = list.querySelector("[data-blank] > [data-row]")?.cloneNode(true);
        if (!(blank instanceof HTMLElement)) return;
        control.after(blank);
        blank.querySelector("input")?.focus();
      } else if (row && type === "remove") {
        row.remove();
        list.querySelector<HTMLButtonElement>("[data-row-action=add]")?.focus();
      }
    };
    const submit = async (event: SubmitEvent) => {
      event.preventDefault();
      if (form.hasAttribute("aria-busy")) return;
      const deleting = event.submitter?.hasAttribute("data-confirm-delete") === true;
      if (deleting && (!deleteProof || !dialog.current?.open)) return;
      if (deleting) dialog.current?.close();
      const { data, unlock } = beginSubmission(form);
      setError("");
      setPending(true);
      const unknown = errors.unavailable;
      let committed = false;
      try {
        let result;
        if (deleting && deleteProof) {
          const confirmation = new FormData();
          confirmation.set("id", data.get("id") ?? "");
          confirmation.set("revision", data.get("revision") ?? "");
          confirmation.set("deleteProof", deleteProof);
          result = await submitDeleteApplication(confirmation);
        } else {
          result = creating ? await submitNewApplication(data) : await submitApplicationProgress(data);
        }
        if (result.location) {
          committed = true;
          window.location.assign(result.location);
          return;
        }
        if (creating && result.error === "invalid-input") {
          setError(
            tr("Check the required fields, dates, source link and text lengths. Your input is still here."),
          );
        } else {
          setError(
            deleting && result.error === "unavailable"
              ? tr("Could not confirm deletion. Reopen Career to check the application.")
              : (errors[result.error ?? ""] ?? unknown),
          );
        }
      } catch {
        if (deleting)
          setError(
            committed
              ? tr("Deleted. Reopen Career to see the list.")
              : tr("Could not confirm deletion. Reopen Career to check the application."),
          );
        else setError(committed ? tr("Saved. Reopen Career to see your progress.") : unknown);
      }
      unlock();
      setPending(false);
      requestAnimationFrame(() => feedback.current?.focus());
    };
    form.addEventListener("submit", submit);
    form.addEventListener("click", changeRows);
    form.addEventListener("input", updateLanguage);
    setReady(true);
    return () => {
      form.removeEventListener("submit", submit);
      form.removeEventListener("click", changeRows);
      form.removeEventListener("input", updateLanguage);
    };
  }, [tr, creating, deleteProof]);
  return (
    <div className="quant-actions">
      <button
        ref={button}
        disabled={!ready || !!pending}
        type="submit"
        className="diary-button diary-button-primary"
      >
        {pending ? tr("Saving…") : creating ? tr("Add application") : tr("Save progress")}
      </button>
      {deleteProof && (
        <>
          <button
            type="button"
            className="diary-button diary-button-secondary diary-danger-button"
            disabled={!ready || pending}
            onClick={() => dialog.current?.showModal()}
          >
            {tr("Delete application")}
          </button>
          <dialog
            ref={dialog}
            className="quant-dialog application-delete-dialog"
            aria-labelledby="application-delete-title"
            aria-describedby="application-delete-description"
          >
            <h2 id="application-delete-title">{tr("Delete application?")}</h2>
            <p id="application-delete-description">
              {tr("Permanently delete")} {children}
              {tr(", its timeline and application notes?")}
            </p>
            <div className="quant-actions">
              <button
                type="button"
                className="diary-button diary-button-secondary"
                onClick={() => dialog.current?.close()}
              >
                {tr("Cancel")}
              </button>
              <button
                type="submit"
                formNoValidate
                data-confirm-delete
                className="diary-button diary-button-secondary diary-danger-button"
              >
                {tr("Delete permanently")}
              </button>
            </div>
          </dialog>
        </>
      )}
      {error ? (
        <p className="diary-inline-error" ref={feedback} tabIndex={-1} role="alert">
          {tr(error)}
        </p>
      ) : null}
    </div>
  );
}
