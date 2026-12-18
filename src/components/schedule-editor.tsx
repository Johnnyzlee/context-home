import "server-only";
import { getTranslations } from "@/lib/i18n/server";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Repeat2 } from "lucide-react";
import { PageHeading } from "@/components/knowledge-ui";
import { MarkdownEditorControls } from "@/components/thread-editor";
import { ScheduleForm } from "@/components/schedule-form";
import { ScheduleType, ScheduleLinksEditor, ScheduleTagPicker } from "@/components/schedule-controls";
import { PlanningText } from "@/components/planning-text";
import { ScheduleDateEditor } from "@/components/schedule-date-editor";
import { planningLanguage } from "@/lib/planning-language";
import { scheduleItems } from "@/lib/schedule";
import { schedulePath, scheduleTagLabels, scheduleWeekdayLabels, ScheduleError } from "@/lib/schedule-format";

export async function ScheduleEditor({
  id,
  copy,
  pending,
  saved,
}: {
  id?: string;
  copy?: string;
  pending?: boolean;
  saved?: string;
}) {
  const tr = await getTranslations();
  let items;
  try {
    items = await scheduleItems();
  } catch (error) {
    if (!(error instanceof ScheduleError)) throw error;
    return (
      <div className="page-stack">
        <h1>{tr("Schedule unavailable")}</h1>
        <p>{tr("Editing is unavailable until storage returns.")}</p>
        <a className="text-link" href="/schedule">
          {tr("Back to Schedule")}
        </a>
      </div>
    );
  }
  const source = items.find((item) => item.id === (id ?? copy));
  if ((id !== undefined || copy !== undefined) && !source) notFound();
  const previous = items.find((item) => item.id === saved);
  const weekly = source?.kind === "recurring" ? source : undefined;
  const format = source?.noteFormat ?? "markdown";
  const cancel = source ? schedulePath(source) : "/schedule";
  const locations = new Set(items.map((item) => item.location).filter(Boolean));
  const labels = new Set(items.flatMap((item) => item.links?.map((link) => link.label) ?? []));
  // Preserve the selected spelling and order when editing or duplicating.
  const tagOptions = new Map<string, string>();
  for (const name of [...(source?.customTags ?? []), ...items.flatMap((item) => item.customTags)]) {
    if (!tagOptions.has(name.toLowerCase())) tagOptions.set(name.toLowerCase(), name);
  }
  return (
    <div className="page-stack schedule-editor">
      <a className="schedule-back" href={cancel}>
        <ArrowLeft size={15} /> {tr("Schedule")}
      </a>
      <PageHeading
        title={
          id
            ? tr("Edit schedule")
            : copy
              ? tr("Duplicate schedule")
              : pending
                ? tr("Add reminder")
                : tr("Add schedule")
        }
        description={
          id
            ? tr("Changes apply to this") + " " + (weekly ? tr("entire weekly pattern.") : tr("entry."))
            : copy
              ? tr("Choose new dates and review the copied details. The original stays unchanged.")
              : tr("Start with a title. You can add the details later.")
        }
      />
      {previous && (
        <p className="inventory-success" role="status">
          {tr("Schedule saved.")}{" "}
          <a className="text-link" href={schedulePath(previous)}>
            {tr("View entry")}
          </a>
        </p>
      )}
      <ScheduleForm
        key={saved}
        mode={id ? "edit" : "create"}
        cancel={
          <a className="schedule-cancel" href={cancel}>
            {tr("Cancel")}
          </a>
        }
      >
        <input type="hidden" name="id" value={id ?? "event-" + randomUUID()} />
        {id && <input type="hidden" name="revision" value={source?.revision} />}
        <section className="schedule-sheet">
          <div className="schedule-title-label">
            {weekly ? <Repeat2 size={17} /> : <CalendarDays size={17} />}
            <label htmlFor="schedule-title">{tr("Title")}</label>
            {id && <span>{weekly ? tr("Recurring") : tr("One-off")}</span>}
          </div>
          <input
            id="schedule-title"
            name="title"
            required
            maxLength={1000}
            placeholder={tr("What’s on your schedule?")}
            lang={planningLanguage(source?.title ?? "")}
            defaultValue={source?.title}
          />
        </section>
        <ScheduleType
          initial={source?.kind ?? "one-off"}
          locked={!!id}
          dated={
            <>
              <ScheduleDateEditor
                entry={id && source?.kind === "one-off" ? source : undefined}
                pending={pending}
              />
              <p className="schedule-hint">
                {tr("Leave the start date blank to keep this in Pending dates.")}
              </p>
            </>
          }
          weekly={
            <div className="schedule-timing">
              <fieldset className="schedule-pills">
                <legend>{tr("Repeat on")}</legend>
                {Object.entries(scheduleWeekdayLabels).map(([key, name]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      name="weekdays"
                      value={key}
                      aria-label={tr(name)}
                      defaultChecked={weekly?.weekdays.some((day) => day === key)}
                    />
                    {tr.zh ? tr(name).replace("星期", "周") : name.slice(0, 3)}
                  </label>
                ))}
              </fieldset>
              <div className="schedule-pair">
                <label className="diary-field">
                  {tr("Starts on (optional)")}
                  <input
                    type="date"
                    name="startsOn"
                    min="1000-01-01"
                    max="9999-12-31"
                    defaultValue={id ? weekly?.startsOn : ""}
                  />
                </label>
                <label className="diary-field">
                  {tr("Ends on (optional)")}
                  <input
                    type="date"
                    name="weeklyEnd"
                    min="1000-01-01"
                    max="9999-12-31"
                    defaultValue={id ? weekly?.endsOn : ""}
                  />
                </label>
              </div>
              <fieldset className="schedule-switch">
                <legend>{tr("Status")}</legend>
                <label>
                  <input
                    type="radio"
                    name="status"
                    value="confirmed"
                    defaultChecked={weekly?.status !== "trial"}
                  />
                  {tr("Confirmed")}
                </label>
                <label>
                  <input
                    type="radio"
                    name="status"
                    value="trial"
                    defaultChecked={weekly?.status === "trial"}
                  />
                  {tr("Trial")}
                </label>
              </fieldset>
              <p className="schedule-hint">
                {tr("Only confirmed occurrences appear on Overview. Weekly schedules require a time.")}
              </p>
            </div>
          }
          common={
            <>
              <div className="schedule-pair">
                <label className="diary-field">
                  {tr("Time")}
                  <input
                    name="time"
                    maxLength={2000}
                    defaultValue={source?.time}
                    lang={planningLanguage(source?.time ?? "")}
                    placeholder={tr("14:00–16:00 or Evening")}
                  />
                </label>
                <label className="diary-field">
                  {tr("Location")}
                  <input
                    name="location"
                    list="schedule-locations"
                    maxLength={4000}
                    defaultValue={source?.location}
                    lang={planningLanguage(source?.location ?? "")}
                    placeholder={tr("Place or meeting platform")}
                  />
                </label>
              </div>
              <datalist id="schedule-locations">
                {Array.from(locations).map((location) => (
                  <option key={location} value={location} />
                ))}
              </datalist>
              <ScheduleTagPicker>
                {Object.entries(scheduleTagLabels).map(([key, name]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      name="tags"
                      value={key}
                      defaultChecked={source?.tags.some((tag) => tag === key)}
                    />
                    {tr(name)}
                  </label>
                ))}
                {Array.from(tagOptions.values(), (name) => (
                  <label key={name}>
                    <input
                      type="checkbox"
                      name="customTags"
                      value={name}
                      defaultChecked={source?.customTags.includes(name)}
                    />
                    <PlanningText>{name}</PlanningText>
                  </label>
                ))}
              </ScheduleTagPicker>
            </>
          }
          course={
            <details
              className="schedule-course"
              open={!!(weekly?.instructor || weekly?.section || weekly?.tags.includes("course"))}
            >
              <summary>{tr("Course details")}</summary>
              <div className="schedule-pair">
                <label className="diary-field">
                  {tr("Instructor")}
                  <input
                    name="instructor"
                    maxLength={1000}
                    lang={planningLanguage(weekly?.instructor ?? "")}
                    defaultValue={weekly?.instructor}
                  />
                </label>
                <label className="diary-field">
                  {tr("Section")}
                  <input
                    name="section"
                    maxLength={500}
                    lang={planningLanguage(weekly?.section ?? "")}
                    defaultValue={weekly?.section}
                  />
                </label>
              </div>
            </details>
          }
          links={
            <>
              <datalist id="schedule-labels">
                {Array.from(labels).map((label) => (
                  <option key={label} value={label} />
                ))}
              </datalist>
              <ScheduleLinksEditor>
                {(source?.links?.length ? source.links : [{ href: "", label: "" }]).map((link, index) => (
                  <div key={index} className="schedule-link-fields">
                    <label className="diary-field">
                      {tr("Link label")}
                      <input
                        name="label"
                        list="schedule-labels"
                        placeholder={tr("Event email")}
                        maxLength={500}
                        defaultValue={link.label}
                        lang={planningLanguage(link.label)}
                      />
                    </label>
                    <label className="diary-field">
                      {tr("URL")}
                      <input
                        name="href"
                        type="url"
                        placeholder="https://"
                        maxLength={8192}
                        defaultValue={link.href}
                      />
                    </label>
                  </div>
                ))}
              </ScheduleLinksEditor>
            </>
          }
        />
        <section className="schedule-sheet">
          <div className="diary-field markdown-editor">
            <div className="markdown-field-heading">
              <h2>
                <label htmlFor="schedule-note">{tr("Notes")}</label>
              </h2>
              <div className="markdown-format">
                <label htmlFor="schedule-note-format">{tr("Format")}</label>
                <select id="schedule-note-format" name="noteFormat" defaultValue={format}>
                  <option value="markdown">Markdown</option>
                  <option value="plain">{tr("Plain text")}</option>
                </select>
              </div>
            </div>
            <MarkdownEditorControls inputId="schedule-note" initialFormat={format} />
            <textarea
              id="schedule-note"
              name="note"
              rows={6}
              maxLength={40000}
              defaultValue={source?.note}
              lang={planningLanguage(source?.note ?? "")}
              placeholder={tr("Preparation, directions or anything else to remember…")}
            />
          </div>
        </section>
      </ScheduleForm>
    </div>
  );
}
