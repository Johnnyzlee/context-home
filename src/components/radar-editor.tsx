import "server-only";
import { randomUUID } from "node:crypto";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { PlanningText } from "@/components/planning-text";
import { RadarDates, RadarForm } from "@/components/radar-controls";
import { RadarDateFields } from "@/components/radar-date-fields";
import { RadarUnavailable } from "@/components/radar-ui";
import { ScheduleLinksEditor, ScheduleTagPicker } from "@/components/schedule-controls";
import { MarkdownEditorControls } from "@/components/thread-editor";
import { radarItem, radarSuggestions } from "@/lib/radar";
import { radarZones } from "@/lib/radar-dates";
import { RadarError, radarLimits, radarPath, radarQuery, type RadarView } from "@/lib/radar-format";

export async function RadarEditor({ id, view }: { id?: string; view: RadarView }) {
  let item, suggestions;
  try {
    [item, suggestions] = await Promise.all([id ? radarItem(id) : undefined, radarSuggestions()]);
  } catch (error) {
    if (!(error instanceof RadarError)) throw error;
    if (error.code === "invalid") notFound();
    return <RadarUnavailable />;
  }
  if (id && !item) notFound();
  const mode = item ? "edit" : "create";
  const back = radarPath(view) + (item ? "#radar-" + item.id : "");
  const expiration = item?.expiration ?? "last";
  const selected = new Set(item?.tags.map((tag) => tag.toLowerCase()));

  return (
    <div className="page-stack schedule-editor radar-editor">
      <a className="schedule-back" href={back}>
        <ArrowLeft size={16} aria-hidden="true" /> Radar
      </a>
      <PageHeading
        title={item ? "Edit item" : "Add to Radar"}
        description="Only a title is required. Leave dates empty to save an idea for Someday."
      />
      <noscript>Enable JavaScript to edit and save items.</noscript>
      <RadarForm
        mode={mode}
        cancel={
          <a className="schedule-cancel" href={back}>
            Cancel
          </a>
        }
      >
        <input type="hidden" name="id" value={item?.id ?? randomUUID()} />
        <input type="hidden" name="operation" value={mode} />
        <input type="hidden" name="filters" value={radarQuery(view).toString()} />
        {item && <input type="hidden" name="revision" value={item.revision} />}
        <section className="schedule-sheet" aria-label="Item details">
          {item?.archived != null && (
            <p className="schedule-hint">This item will stay archived until you restore it.</p>
          )}
          <label className="diary-field">
            Title *
            <input
              name="title"
              required
              pattern=".*\S.*"
              maxLength={radarLimits.title}
              dir="auto"
              defaultValue={item?.title}
              title="Enter an item title."
            />
          </label>
          <div className="schedule-pair">
            <label className="diary-field">
              Category
              <input
                name="category"
                maxLength={radarLimits.category}
                list="radar-categories"
                dir="auto"
                defaultValue={item?.category}
                placeholder="Choose or type a category"
              />
            </label>
            <label className="diary-field">
              Location
              <input
                name="location"
                maxLength={radarLimits.location}
                list="radar-locations"
                dir="auto"
                defaultValue={item?.location}
                placeholder="Place or platform"
              />
            </label>
          </div>
          <datalist id="radar-categories">
            {suggestions.categories.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
          <datalist id="radar-locations">
            {suggestions.locations.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
          <ScheduleTagPicker>
            {suggestions.tags.map((name) => (
              <label key={name}>
                <input
                  type="checkbox"
                  name="customTags"
                  value={name}
                  defaultChecked={selected.has(name.toLowerCase())}
                />
                <PlanningText>{name}</PlanningText>
              </label>
            ))}
          </ScheduleTagPicker>
        </section>
        <section className="schedule-sheet">
          <div className="schedule-sheet-heading">
            <h2>Dates</h2>
            <p>Add a single date, a range or several milestones. Times default to Hong Kong.</p>
          </div>
          <datalist id="radar-zones">
            {radarZones.map((zone) => (
              <option key={zone} value={zone} />
            ))}
          </datalist>
          <RadarDates>
            {item?.dates.map((date) => (
              <RadarDateFields key={date.id} id={date.id} date={date} selected={expiration === date.id} />
            ))}
          </RadarDates>
          <fieldset className="radar-expiration">
            <legend>Expiration</legend>
            <label className="radar-radio">
              <input name="expiration" type="radio" value="last" defaultChecked={expiration === "last"} />
              After the last date
            </label>
            <label className="radar-radio">
              <input name="expiration" type="radio" value="never" defaultChecked={expiration === "never"} />
              Never expire
            </label>
          </fieldset>
          <p className="schedule-hint">
            Or choose a specific date above. Expired items move to Archive. Items that never expire move to
            Someday after their last date.
          </p>
        </section>
        <section className="schedule-sheet">
          <div className="schedule-sheet-heading">
            <h2>Links</h2>
            <p>Leave the label blank to show the website name.</p>
          </div>
          <ScheduleLinksEditor>
            {item?.links.map(({ label, href }, index) => (
              <div className="schedule-link-fields" key={index}>
                <label className="diary-field">
                  Link label
                  <input name="label" maxLength={500} dir="auto" defaultValue={label} />
                </label>
                <label className="diary-field">
                  URL
                  <input name="href" type="url" maxLength={8192} placeholder="https://" defaultValue={href} />
                </label>
              </div>
            ))}
          </ScheduleLinksEditor>
        </section>
        <section className="schedule-sheet">
          <div className="diary-field markdown-editor">
            <h2>
              <label htmlFor="radar-notes">Notes</label>
            </h2>
            <MarkdownEditorControls inputId="radar-notes" initialFormat="markdown" />
            <textarea
              name="notes"
              id="radar-notes"
              rows={4}
              dir="auto"
              maxLength={radarLimits.notes}
              defaultValue={item?.notes}
              placeholder="Write a note in Markdown…"
            />
          </div>
        </section>
      </RadarForm>
    </div>
  );
}
