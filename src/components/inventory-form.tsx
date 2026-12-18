"use client";
import { useTranslations } from "@/lib/i18n/client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { Plus, Trash2 } from "lucide-react";
import { submitInventory } from "@/app/(knowledge)/inventory/actions";
import { beginSubmission } from "@/lib/form-submission";

const subscribe = () => () => {};

const errors = {
  invalid: "Check the item name and field lengths.",
  conflict: "This item changed or was already saved. Check the list before trying again.",
  unavailable: "We couldn’t confirm the change. Check the list before retrying.",
};

// Only the controls are interactive. The server renders all fields and return links.
export function InventoryForm({
  mode,
  children,
  cancel,
}: {
  mode: "create" | "edit" | "delete";
  children: ReactNode;
  cancel?: ReactNode;
}) {
  const tr = useTranslations();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const failure = useRef<HTMLParagraphElement>(null);
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const deleting = mode === "delete";
  useEffect(() => {
    if (error) failure.current?.focus();
  }, [error]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.hasAttribute("aria-busy")) return;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    if (deleting && button?.getAttribute("name") !== "confirm_delete") {
      dialog.current?.showModal();
      return;
    }
    dialog.current?.close();
    const { data, unlock } = beginSubmission(form);
    if (deleting) data.set("confirm_delete", "yes");
    if (button?.getAttribute("name") === "another") data.set("another", "yes");
    setError("");
    setBusy(deleting ? tr("Deleting…") : tr("Saving…"));
    try {
      const result = await submitInventory(data);
      if (result.location) {
        setBusy(tr("Saved. Opening…"));
        window.location.assign(result.location);
        return;
      }
      setError(errors[result.error ?? "unavailable"]);
    } catch {
      setError(errors.unavailable);
    }
    unlock();
    setBusy("");
  }

  return (
    <form method="post" onSubmit={submit} className={deleting ? "wallet-submit" : "diary-form wallet-form"}>
      {children}
      {error && (
        <p className="diary-inline-error" role="alert" ref={failure} tabIndex={-1}>
          {tr(error)}
        </p>
      )}
      <div className="wallet-actions">
        <button
          type="submit"
          disabled={!ready || !!busy}
          className={deleting ? "diary-button diary-button-secondary" : "diary-button diary-button-primary"}
        >
          {deleting && <Trash2 size={14} aria-hidden="true" />}
          <span aria-live="polite">
            {busy || (deleting ? tr("Delete") : mode === "edit" ? tr("Save changes") : tr("Save item"))}
          </span>
        </button>
        {mode === "create" && (
          <button
            className="diary-button diary-button-secondary"
            type="submit"
            name="another"
            disabled={!ready || !!busy}
          >
            <Plus size={15} aria-hidden="true" /> {tr("Save and add another")}
          </button>
        )}
        {!busy && cancel}
      </div>
      {deleting && (
        <dialog className="quant-dialog" aria-labelledby={title} ref={dialog}>
          <h2 id={title}>{tr("Delete this item?")}</h2>
          <p className="diary-field-help">
            {tr("This permanently removes the item and its details from Inventory.")}
          </p>
          <div className="wallet-actions">
            <button
              type="button"
              className="diary-button diary-button-secondary"
              onClick={() => dialog.current?.close()}
            >
              {tr("Cancel deletion")}
            </button>
            <button type="submit" name="confirm_delete" className="diary-button diary-button-primary">
              {tr("Delete permanently")}
            </button>
          </div>
        </dialog>
      )}
      <noscript>{tr("Enable JavaScript to save or delete items.")}</noscript>
    </form>
  );
}
