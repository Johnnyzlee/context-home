"use client";
import { useTranslations } from "@/lib/i18n/client";

import { Children, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2, X } from "lucide-react";
import { planningLanguage } from "@/lib/planning-language";
import {
  normalizeTagName,
  scheduleErrors,
  scheduleTagLength,
  scheduleTagLimit,
  validScheduleUrl,
  validTagName,
  type ScheduleKind,
} from "@/lib/schedule-format";

// Saved options are rendered on the server. Only unsaved names live here.
export function ScheduleTagPicker({ children }: { children: ReactNode }) {
  const tr = useTranslations();
  const [adding, setAdding] = useState(false);
  const [drafts, setDrafts] = useState<string[]>([]);
  const [error, setError] = useState("");
  const group = useRef<HTMLFieldSetElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function close(selected?: HTMLInputElement) {
    setAdding(false);
    setError("");
    requestAnimationFrame(() => (selected ?? trigger.current)?.focus());
  }

  function add() {
    const field = input.current;
    if (!field || !group.current) return;
    const name = normalizeTagName(field.value);
    const options = Array.from(group.current.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    const existing = options.find(
      (option) => option.labels?.[0].textContent?.trim().toLowerCase() === name.toLowerCase(),
    );
    if (
      !validTagName(name) ||
      (!existing?.checked && options.filter((option) => option.checked).length >= scheduleTagLimit)
    ) {
      setError(scheduleErrors.tags);
      field.focus();
      return;
    }
    if (existing && !existing.checked) existing.click();
    if (!existing) setDrafts((current) => [...current, name]);
    close(existing);
  }

  return (
    <fieldset className="schedule-pills schedule-tag-picker" ref={group}>
      <legend>{tr("Tags")}</legend>
      {children}
      {drafts.map((name) => (
        <label key={name}>
          <input type="checkbox" name="customTags" value={name} defaultChecked />
          <span lang={planningLanguage(name)}>{name}</span>
        </label>
      ))}
      {adding ? (
        <div className="schedule-tag-new">
          <input
            ref={input}
            autoFocus
            name="newTag"
            aria-label={tr("New tag name")}
            placeholder={tr("Tag name")}
            autoComplete="off"
            maxLength={scheduleTagLength}
            aria-invalid={!!error}
            onChange={() => setError("")}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Enter" || event.key === "Escape") {
                event.preventDefault();
                if (event.key === "Enter") add();
                else close();
              }
            }}
          />
          <button type="button" onClick={add}>
            {tr("Add")}
          </button>
          <button type="button" aria-label={tr("Cancel adding tag")} onClick={() => close()}>
            <X size={15} />
          </button>
        </div>
      ) : (
        <button type="button" ref={trigger} className="schedule-tag-add" onClick={() => setAdding(true)}>
          <Plus size={14} /> {tr("Add tag")}
        </button>
      )}
      {error && (
        <span className="schedule-error" role="alert">
          {error}
        </span>
      )}
    </fieldset>
  );
}

export function ScheduleType({
  initial,
  locked,
  dated,
  weekly,
  common,
  course,
  links,
}: {
  initial: ScheduleKind;
  locked: boolean;
  dated: ReactNode;
  weekly: ReactNode;
  common: ReactNode;
  course: ReactNode;
  links: ReactNode;
}) {
  const tr = useTranslations();
  const [kind, setKind] = useState(initial);
  const recurring = kind === "recurring";
  return (
    <>
      <section className="schedule-sheet">
        {locked ? (
          <input type="hidden" name="kind" value={kind} />
        ) : (
          <fieldset className="schedule-switch">
            <legend>{tr("Schedule type")}</legend>
            <label>
              <input
                type="radio"
                name="kind"
                value="one-off"
                checked={!recurring}
                onChange={() => setKind("one-off")}
              />
              {tr("One-off")}
            </label>
            <label>
              <input
                type="radio"
                name="kind"
                value="recurring"
                checked={recurring}
                onChange={() => setKind("recurring")}
              />
              {tr("Recurring")}
            </label>
          </fieldset>
        )}
        <fieldset disabled={recurring} hidden={recurring}>
          {dated}
        </fieldset>
        <fieldset disabled={!recurring} hidden={!recurring}>
          {weekly}
        </fieldset>
        {common}
        <fieldset disabled={!recurring} hidden={!recurring}>
          {course}
        </fieldset>
      </section>
      <section className="schedule-sheet">
        <div className="schedule-sheet-heading">
          <h2>{tr("Links")}</h2>
          {!recurring && <p>{tr("The first link is the shortcut on Overview.")}</p>}
        </div>
        {links}
      </section>
    </>
  );
}

// Existing inputs arrive as server-rendered slots. Keep the same input nodes
// (and unsaved values) when the Owner changes their display order.
export function ScheduleLinksEditor({ children }: { children: ReactNode }) {
  const tr = useTranslations();
  const initial = Children.toArray(children);
  const next = useRef(initial.length);
  const list = useRef<HTMLDivElement>(null);
  const [order, setOrder] = useState(() => initial.map((_, i) => i));
  function update(ids: number[], focus: number) {
    setOrder(ids);
    list.current?.dispatchEvent(new Event("input", { bubbles: true }));
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLInputElement>('[data-link="' + focus + '"] input')?.focus(),
    );
  }
  function move(index: number, to: number) {
    const ids = [...order];
    const [id] = ids.splice(index, 1);
    ids.splice(to, 0, id);
    update(ids, id);
  }
  return (
    <div className="schedule-links" ref={list}>
      {order.map((id, i) => (
        <div key={id} className="schedule-link-line" data-link={id}>
          <span className="schedule-link-index">{i + 1}</span>
          {initial[id] ?? (
            <>
              <label className="diary-field">
                {tr("Link label")}
                <input name="label" list="schedule-labels" placeholder={tr("Event email")} maxLength={500} />
              </label>
              <label className="diary-field">
                {tr("URL")}
                <input
                  name="href"
                  type="url"
                  placeholder="https://"
                  maxLength={8192}
                  onInput={(e) => e.currentTarget.setCustomValidity("")}
                />
              </label>
            </>
          )}
          <div className="schedule-link-tools">
            <button
              type="button"
              title={tr("Open link")}
              aria-label={tr("Open link") + " " + (i + 1)}
              onClick={(e) => {
                const input = e.currentTarget
                  .closest(".schedule-link-line")!
                  .querySelector<HTMLInputElement>('[name="href"]')!;
                input.setCustomValidity("");
                if (validScheduleUrl(input.value)) window.open(input.value, "_blank", "noopener,noreferrer");
                else {
                  input.setCustomValidity(tr("Enter a valid HTTP or HTTPS address."));
                  input.reportValidity();
                  input.setCustomValidity("");
                }
              }}
            >
              <ExternalLink />
            </button>
            <button
              type="button"
              title={tr("Move up")}
              aria-label={tr.zh ? "上移链接 " + (i + 1) : "Move link " + (i + 1) + " up"}
              disabled={!i}
              onClick={() => move(i, i - 1)}
            >
              <ArrowUp />
            </button>
            <button
              type="button"
              title={tr("Move down")}
              aria-label={tr.zh ? "下移链接 " + (i + 1) : "Move link " + (i + 1) + " down"}
              disabled={i === order.length - 1}
              onClick={() => move(i, i + 1)}
            >
              <ArrowDown />
            </button>
            <button
              type="button"
              title={tr("Remove link")}
              aria-label={tr("Remove link") + " " + (i + 1)}
              onClick={() =>
                update(
                  order.filter((key) => key !== id),
                  order[i + 1] ?? order[i - 1],
                )
              }
            >
              <Trash2 />
            </button>
          </div>
        </div>
      ))}
      <button
        className="schedule-inline"
        type="button"
        onClick={() => {
          const id = next.current++;
          update([...order, id], id);
        }}
      >
        <Plus size={15} /> {tr("Add link")}
      </button>
    </div>
  );
}
