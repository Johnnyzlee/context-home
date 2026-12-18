"use client";
import { useTranslations } from "@/lib/i18n/client";

import type { RadarDate } from "@/lib/radar-dates";
import { radarLimits } from "@/lib/radar-format";

// Server-rendered for stored dates. The editor also uses the empty variant
// for new rows, keeping form names and validation identical.
export function RadarDateFields({
  id,
  date,
  selected,
}: {
  id: string;
  date?: RadarDate;
  selected?: boolean;
}) {
  const tr = useTranslations();
  const extended = date && (date.time || date.endTime || date.endDate || date.zone !== "Asia/Hong_Kong");
  return (
    <>
      <input type="hidden" name="dateId" value={id} />
      <div className="radar-date-main">
        <label className="diary-field">
          {tr("Date")}
          <input name={id + ".date"} type="date" required max="9999-12-31" defaultValue={date?.date} />
        </label>
        <label className="diary-field">
          {tr("Label")}
          <input
            name={id + ".label"}
            maxLength={radarLimits.label}
            defaultValue={date?.label}
            placeholder={tr("Submission deadline, presale…")}
            dir="auto"
          />
        </label>
      </div>
      <details className="radar-date-extra" open={!!extended}>
        <summary>{tr("Time, end date & time zone")}</summary>
        <div className="radar-time-grid">
          <label className="diary-field">
            {tr("Start time")}
            <input name={id + ".time"} type="time" defaultValue={date?.time} />
          </label>
          <label className="diary-field">
            {tr("End date")}
            <input name={id + ".endDate"} type="date" max="9999-12-31" defaultValue={date?.endDate} />
          </label>
          <label className="diary-field">
            {tr("End time")}
            <input name={id + ".endTime"} type="time" defaultValue={date?.endTime} />
          </label>
          <label className="diary-field">
            {tr("Time zone")}
            <input
              name={id + ".zone"}
              list="radar-zones"
              placeholder="Asia/Hong_Kong"
              maxLength={80}
              defaultValue={date?.zone === "Asia/Hong_Kong" ? "" : date?.zone}
            />
          </label>
        </div>
        <p className="schedule-hint">
          {tr(
            "For a precise deadline, fill in End time only. Without an end time, the final day is included. AoE uses UTC−12.",
          )}
        </p>
      </details>
      <label className="radar-radio">
        <input type="radio" name="expiration" value={id} defaultChecked={selected} />{" "}
        {tr("Expire after this date")}
      </label>
    </>
  );
}
