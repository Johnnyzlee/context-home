"use client";
import { useTranslations } from "@/lib/i18n/client";

import {
  Children,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { Archive, ArchiveRestore, Plus, Trash2, X } from "lucide-react";
import { submitRadar } from "@/app/(knowledge)/radar/actions";
import { RadarDateFields } from "@/components/radar-date-fields";
import { beginSubmission } from "@/lib/form-submission";
import { radarErrors, radarLimits } from "@/lib/radar-format";

const subscribe = () => () => {};

export function RadarDates({ children }: { children: ReactNode }) {
  const tr = useTranslations();
  const existing = Children.toArray(children);
  const [rows, setRows] = useState(() => existing.map((_, index): number | string => index));
  const [blocked, setBlocked] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const add = useRef<HTMLButtonElement>(null);

  function change(next: typeof rows, index: number) {
    setRows(next);
    setBlocked(false);
    requestAnimationFrame(() => {
      const input = list.current?.children[index]?.querySelector<HTMLInputElement>('input[type="date"]');
      (input ?? add.current)?.focus();
    });
  }

  function remove(index: number) {
    const selected = list.current?.children[index]?.querySelector<HTMLInputElement>(
      'input[type="radio"]:checked',
    );
    if (selected) {
      setBlocked(true);
      selected.focus();
      return;
    }
    change(
      rows.filter((_, i) => i !== index),
      index,
    );
  }

  return (
    <>
      <div ref={list} className="radar-dates">
        {rows.map((key, index) => (
          <fieldset key={key} className="radar-date-row" tabIndex={-1}>
            <legend className="sr-only">
              {tr("Date")} {index + 1}
            </legend>
            {typeof key === "number" ? existing[key] : <RadarDateFields id={key} />}
            <button
              type="button"
              className="diary-icon-button radar-remove"
              onClick={() => remove(index)}
              aria-label={tr("Remove date") + " " + (index + 1)}
              title={tr("Remove date")}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </fieldset>
        ))}
      </div>
      {blocked && (
        <p role="alert" className="schedule-error">
          {radarErrors.expiration}
        </p>
      )}
      <button
        type="button"
        ref={add}
        className="schedule-inline"
        disabled={rows.length >= radarLimits.dates}
        onClick={() => change([...rows, crypto.randomUUID()], rows.length)}
      >
        <Plus size={15} aria-hidden="true" /> {tr("Add date")}
      </button>
    </>
  );
}

const buttons = {
  create: "Save item",
  edit: "Save changes",
  archive: "Archive",
  restore: "Restore",
  delete: "Delete",
};
type Mode = keyof typeof buttons;

export function RadarForm({
  mode,
  children,
  cancel,
}: {
  mode: Mode;
  children: ReactNode;
  cancel?: ReactNode;
}) {
  const tr = useTranslations();
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const failure = useRef<HTMLParagraphElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const editing = mode === "create" || mode === "edit";
  const Icon = mode === "delete" ? Trash2 : mode === "restore" ? ArchiveRestore : Archive;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!ready || form.hasAttribute("aria-busy")) return;
    if (
      mode === "delete" &&
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") !== "confirm_delete"
    ) {
      dialog.current?.showModal();
      return;
    }
    dialog.current?.close();
    const { data, unlock } = beginSubmission(form);
    if (mode === "delete") data.set("confirm_delete", "yes");
    setError("");
    let focus: HTMLElement | null = null;
    setBusy(mode === "delete" ? tr("Deleting…") : tr("Saving…"));
    try {
      const result = await submitRadar(data);
      if (!("error" in result)) {
        setBusy(tr("Saved. Opening…"));
        window.location.assign(result.location);
        return;
      }
      const message = tr(radarErrors[result.error]);
      if (result.dateIndex != null) {
        const row = form.querySelectorAll<HTMLElement>(".radar-date-row")[result.dateIndex];
        const extra = row?.querySelector("details");
        if (extra) extra.open = true;
        focus = row;
        setError(tr("Date") + " " + (result.dateIndex + 1) + " · " + message);
      } else {
        setError(message);
      }
    } catch {
      setError(radarErrors.unavailable);
    }
    unlock();
    setBusy("");
    requestAnimationFrame(() => (focus ?? failure.current)?.focus());
  }

  return (
    <form method="post" onSubmit={submit} className={editing ? "schedule-form" : "wallet-submit"}>
      {children}
      <div className={editing ? "schedule-save" : "wallet-actions"}>
        {error && (
          <p role="alert" className="schedule-error" ref={failure} tabIndex={-1}>
            {tr(error)}
          </p>
        )}
        {cancel}
        <button
          type="submit"
          disabled={!ready || !!busy}
          className={"diary-button diary-button-" + (editing ? "primary" : "secondary")}
        >
          {!editing && <Icon size={14} aria-hidden="true" />}
          <span aria-live="polite">{busy || tr(buttons[mode])}</span>
        </button>
      </div>
      {mode === "delete" && (
        <dialog className="quant-dialog" ref={dialog} aria-labelledby={title}>
          <h2 id={title}>{tr("Delete this Radar item?")}</h2>
          <p className="diary-field-help">{tr("All dates, links and notes will be permanently removed.")}</p>
          <div className="wallet-actions">
            <button
              className="diary-button diary-button-secondary"
              type="button"
              onClick={() => dialog.current?.close()}
            >
              {tr("Cancel deletion")}
            </button>
            <button className="diary-button diary-button-primary" type="submit" name="confirm_delete">
              {tr("Delete permanently")}
            </button>
          </div>
        </dialog>
      )}
    </form>
  );
}
