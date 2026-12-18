import { useTranslations } from "@/lib/i18n/server";
import { newestUpdatesFirst } from "@/lib/career-timeline";
import { planningLanguage } from "@/lib/planning-language";

function timelineRow(
  item: { date: string; description: string },
  index: number,
  tr: (key: string) => string,
) {
  return (
    <div className="planning-row" data-row key={index}>
      <label className="diary-field">
        {tr("Date")}
        <input type="date" name="date" defaultValue={item.date} />
      </label>
      <label className="diary-field">
        {tr("Update")}
        <textarea
          name="description"
          rows={3}
          maxLength={40002}
          lang={planningLanguage(item.description)}
          defaultValue={item.description}
        />
      </label>
      <button type="button" className="text-link" data-row-action="remove">
        {tr("Remove update")}
      </button>
    </div>
  );
}
export function CareerProgressFields({
  progress,
}: {
  progress: {
    currentStatus: string;
    notes?: string;
    nextStep: string;
    history: readonly { date: string; description: string }[];
  };
}) {
  const tr = useTranslations();
  return (
    <>
      <label className="diary-field">
        {tr("Current status")}
        <textarea
          name="currentStatus"
          rows={3}
          maxLength={20000}
          lang={planningLanguage(progress.currentStatus)}
          defaultValue={progress.currentStatus}
        />
      </label>
      <label className="diary-field">
        {tr("Next step (optional)")}
        <textarea
          name="nextStep"
          rows={3}
          maxLength={20000}
          lang={planningLanguage(progress.nextStep)}
          defaultValue={progress.nextStep}
        />
      </label>
      <label className="diary-field">
        {tr("Application notes (optional)")}
        <textarea
          name="applicationNotes"
          rows={3}
          maxLength={23000}
          lang={planningLanguage(progress.notes ?? "")}
          defaultValue={progress.notes ?? ""}
        />
      </label>
      <fieldset className="planning-rows" data-rows>
        <legend>{tr("Timeline")}</legend>
        <p className="diary-field-help">{tr("Enter a date and description for each update.")}</p>
        <fieldset hidden disabled data-blank>
          {timelineRow({ date: "", description: "" }, -1, tr)}
        </fieldset>
        <button type="button" className="diary-button diary-button-secondary" data-row-action="add">
          {tr("Add update")}
        </button>
        {newestUpdatesFirst(progress.history).map((item, index) => timelineRow(item, index, tr))}
      </fieldset>
    </>
  );
}
