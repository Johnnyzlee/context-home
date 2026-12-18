import { useTranslations } from "@/lib/i18n/server";
import { DateChoice } from "@/components/schedule-form";
import { planningLanguage } from "@/lib/planning-language";
import type { ScheduleCard } from "@/lib/schedule-format";

export function ScheduleDateEditor({ entry, pending = false }: { entry?: ScheduleCard; pending?: boolean }) {
  const tr = useTranslations();
  const date = entry && "date" in entry ? entry.date : "";
  return (
    <DateChoice
      pending={entry ? !date : pending}
      range={!!entry?.endsOn}
      start={
        <label className="diary-field">
          {tr("Start date")}
          <input type="date" name="date" min="1000-01-01" max="9999-12-31" defaultValue={date} />
        </label>
      }
      end={
        <label className="diary-field">
          {tr("End date")}
          <input type="date" name="endsOn" min="1000-01-01" max="9999-12-31" defaultValue={entry?.endsOn} />
        </label>
      }
      estimate={
        <label className="diary-field">
          {tr("Estimated timing")}
          <input
            name="estimate"
            maxLength={1000}
            lang={planningLanguage(entry?.estimate ?? "")}
            defaultValue={entry?.estimate}
            placeholder={tr("Summer 2027, next semester, or leave blank")}
          />
        </label>
      }
    />
  );
}
