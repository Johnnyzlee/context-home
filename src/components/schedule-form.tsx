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
import { CalendarDays, Copy, Eye, MoreHorizontal, Plus, Trash2, X } from "lucide-react";
import { previewSchedule, submitSchedule } from "@/app/(knowledge)/schedule/actions";
import { beginSubmission } from "@/lib/form-submission";
import { scheduleErrors } from "@/lib/schedule-format";
import { planningLanguage } from "@/lib/planning-language";

const subscribe = () => () => {};
type Mode = "create" | "edit" | "delete" | "date";

export function ScheduleForm({
  children,
  mode,
  cancel,
}: {
  children: ReactNode;
  mode: Mode;
  cancel?: ReactNode;
}) {
  const tr = useTranslations();
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const editor = mode === "create" || mode === "edit";
  const [error, setError] = useState<keyof typeof scheduleErrors>();
  const [busy, setBusy] = useState("");
  const [card, setCard] = useState<ReactNode>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const failure = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  useEffect(() => {
    if (!editor) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editor]);
  useEffect(() => {
    if (error) failure.current?.focus();
  }, [error]);
  useEffect(() => {
    if (card) preview.current?.showModal();
  }, [card]);

  function change(event: FormEvent<HTMLFormElement>) {
    dirty.current = true;
    const field = event.target;
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      if (field.type === "text" || field.type === "textarea") field.lang = planningLanguage(field.value);
      if (
        field instanceof HTMLInputElement &&
        field.name === "tags" &&
        field.value === "course" &&
        field.checked
      ) {
        const details = event.currentTarget.querySelector<HTMLDetailsElement>(".schedule-course");
        if (details) details.open = true;
      }
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.hasAttribute("aria-busy")) return;
    const button = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name");
    const { data, unlock } = beginSubmission(form);
    setBusy(button === "preview" ? tr("Preparing…") : mode === "delete" ? tr("Deleting…") : tr("Saving…"));
    setError(undefined);
    if (button === "another") data.set("another", "yes");
    if (mode === "delete") data.set("confirm_delete", "yes");
    if (button === "allowDuplicate") data.set("allowDuplicate", "yes");
    try {
      if (button === "preview") {
        const result = await previewSchedule(data);
        if (result.card) setCard(result.card);
        else setError(result.error);
      } else {
        const result = await submitSchedule(data);
        if (result.location) {
          setBusy(tr("Saved. Opening…"));
          dirty.current = false;
          if (result.location.startsWith("/schedule#") && location.pathname === "/schedule") {
            history.replaceState(history.state, "", result.location);
            location.reload();
          } else window.location.assign(result.location);
          return;
        }
        setError(result.error);
      }
    } catch {
      setError("unavailable");
    }
    unlock();
    setBusy("");
  }
  return (
    <form method="post" onSubmit={submit} onInput={change} className="schedule-form">
      <input type="hidden" name="operation" value={mode} />
      {editor && (
        <button type="submit" hidden disabled={!ready || !!busy}>
          {tr("Save")}
        </button>
      )}
      {children}
      {error && (
        <div role="alert" className="schedule-error" ref={failure} tabIndex={-1}>
          {tr(scheduleErrors[error])}
          {error === "duplicate" && (
            <button className="diary-button diary-button-secondary" name="allowDuplicate" type="submit">
              {tr("Save anyway")}
            </button>
          )}
        </div>
      )}
      <div className="schedule-save">
        {cancel}
        {!editor && (
          <button
            className="diary-button diary-button-secondary"
            type="button"
            disabled={!!busy}
            onClick={(e) => e.currentTarget.closest("dialog")?.close()}
          >
            {tr("Cancel")}
          </button>
        )}
        {editor && (
          <button
            className="diary-button diary-button-secondary"
            type="submit"
            disabled={!ready || !!busy}
            name="preview"
          >
            <Eye size={15} /> {tr("Preview card")}
          </button>
        )}
        {mode === "create" && (
          <button
            className="diary-button diary-button-secondary"
            disabled={!ready || !!busy}
            type="submit"
            name="another"
          >
            <Plus size={15} /> {tr("Save and add another")}
          </button>
        )}
        <button
          className={"diary-button " + (mode === "delete" ? "schedule-danger" : "diary-button-primary")}
          disabled={!ready || !!busy}
          type="submit"
          aria-live="polite"
        >
          {busy ||
            {
              edit: tr("Save changes"),
              create: tr("Save schedule"),
              delete: tr("Delete permanently"),
              date: tr("Save date"),
            }[mode]}
        </button>
      </div>
      <noscript>{tr("Enable JavaScript to use this editor.")}</noscript>
      {editor && (
        <dialog
          ref={preview}
          className="schedule-dialog schedule-preview"
          aria-label={tr("Card preview")}
          onClose={() => setCard(null)}
        >
          <header>
            <h2>{tr("Card preview")}</h2>
            <button type="button" aria-label={tr("Close preview")} onClick={() => preview.current?.close()}>
              <X size={18} />
            </button>
          </header>
          {card}
        </dialog>
      )}
    </form>
  );
}

export function ScheduleMenu({ id, date, remove }: { id: string; date?: ReactNode; remove: ReactNode }) {
  const tr = useTranslations();
  const ref = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<"date" | "delete">();
  const label = useId();
  function close() {
    if (ref.current) ref.current.open = false;
  }
  // Completing an item can move it inside a closed archive without changing the
  // pathname. Restore its anchor once the destination card has mounted.
  useEffect(() => {
    const card = ref.current?.closest("article");
    if (!card || !location.hash.endsWith("-" + id)) return;
    const frame = requestAnimationFrame(() => {
      if (location.hash !== "#" + card.id) return;
      const group = card.closest<HTMLDetailsElement>("details.schedule-past");
      if (group) group.open = true;
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [id]);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
  }, [panel]);
  return (
    <>
      <details
        ref={ref}
        className="schedule-menu"
        onToggle={(e) => {
          const menu = e.currentTarget;
          if (!menu.open) return;
          menu.removeAttribute("data-below");
          const popup = menu.querySelector("div");
          if (popup && popup.getBoundingClientRect().top < 60) menu.setAttribute("data-below", "");
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) close();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            close();
            ref.current?.querySelector("summary")?.focus();
          }
        }}
      >
        <summary className="schedule-completion-button" aria-label={tr("More schedule actions")}>
          <MoreHorizontal size={16} />
        </summary>
        <div>
          {date && (
            <button
              type="button"
              onClick={() => {
                close();
                setPanel("date");
              }}
            >
              <CalendarDays /> {tr("Edit date")}
            </button>
          )}
          <a href={"/schedule/new?copy=" + id}>
            <Copy /> {tr("Duplicate")}
          </a>
          <button
            type="button"
            className="schedule-remove"
            onClick={() => {
              close();
              setPanel("delete");
            }}
          >
            <Trash2 /> {tr("Delete")}
          </button>
        </div>
      </details>
      <dialog
        ref={dialog}
        className="schedule-dialog"
        aria-labelledby={label}
        onClose={() => {
          setPanel(undefined);
          ref.current?.querySelector("summary")?.focus();
        }}
      >
        <header>
          <h2 id={label}>{panel === "date" ? tr("Edit date") : tr("Delete this schedule?")}</h2>
          <button type="button" aria-label={tr("Close dialog")} onClick={() => dialog.current?.close()}>
            <X size={18} />
          </button>
        </header>
        {panel === "date" ? date : panel === "delete" ? remove : null}
      </dialog>
    </>
  );
}

export function DateChoice({
  pending,
  range,
  start,
  end,
  estimate,
}: {
  pending: boolean;
  range: boolean;
  start: ReactNode;
  end: ReactNode;
  estimate: ReactNode;
}) {
  const tr = useTranslations();
  const [waiting, setWaiting] = useState(pending);
  const [span, setSpan] = useState(range);
  return (
    <div className="schedule-timing">
      <fieldset className="schedule-switch">
        <legend>{tr("Date")}</legend>
        <label>
          <input
            type="radio"
            name="timing"
            value="day"
            checked={!waiting}
            onChange={() => setWaiting(false)}
          />
          {tr("Confirmed date")}
        </label>
        <label>
          <input
            type="radio"
            name="timing"
            value="pending"
            checked={waiting}
            onChange={() => setWaiting(true)}
          />
          {tr("Pending date")}
        </label>
      </fieldset>
      <fieldset disabled={waiting} hidden={waiting} className="schedule-pair">
        {start}
        <fieldset disabled={!span} hidden={!span}>
          {end}
        </fieldset>
        <button
          type="button"
          className="schedule-inline"
          aria-expanded={span}
          onClick={(e) => {
            setSpan(!span);
            e.currentTarget.dispatchEvent(new Event("input", { bubbles: true }));
          }}
        >
          {span ? tr("Remove end date") : tr("+ Add end date")}
        </button>
      </fieldset>
      <div hidden={!waiting}>{estimate}</div>
    </div>
  );
}
